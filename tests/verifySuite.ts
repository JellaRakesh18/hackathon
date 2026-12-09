import assert from 'node:assert/strict';
import app from '../server/index.js';
import { createInitialState } from '../server/seedData.js';
import { runMultiAgentSwarm } from '../server/agentEngine.js';

async function runTests() {
  console.log('1. Testing 7-Agent Swarm Orchestration...');
  const seed = createInitialState();
  const plan = runMultiAgentSwarm(structuredClone(seed), {
    prompt:
      'A major flood has occurred in Vijayawada. 500 people need 1000 food packets, 2000 drinking water bottles, 100 first-aid kits, and 200 blankets.',
    autoDispatch: false,
  });

  assert.equal(plan.emergencySummary.location, 'Vijayawada');
  assert.equal(plan.emergencySummary.type, 'Flood');
  assert.equal(plan.emergencySummary.peopleAffected, 500);
  assert.equal(plan.agentExecutionTraces?.length, 7, 'Must execute all 7 agents');
  assert.equal(plan.dispatchedDeliveryIds?.length ?? 0, 0, 'Must NOT auto-dispatch without human confirmation');
  assert.ok(plan.requiredResources.length >= 4, 'Must extract all 4 resource categories');

  const dispatchedPlan = runMultiAgentSwarm(structuredClone(seed), {
    prompt: 'Flood emergency in Vijayawada for 500 people needing water and food packets.',
    autoDispatch: true,
  });
  assert.ok(
    (dispatchedPlan.dispatchedDeliveryIds?.length ?? 0) > 0,
    'Explicitly authorized dispatch should assign vehicles'
  );

  const fallbackPlan = runMultiAgentSwarm(structuredClone(seed), {
    prompt: 'help needed',
    autoDispatch: false,
  });
  assert.equal(fallbackPlan.agentExecutionTraces?.length, 7, 'Sparse prompt must degrade safely across 7 agents');
  console.log('   [PASS] 7-Agent Swarm tests passed');

  console.log('2. Testing Express Server, Security Headers, Rate Limits, Validation & Supabase...');
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 3001;
    const base = `http://127.0.0.1:${port}`;

    // Health check + security headers
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    const health = (await healthRes.json()) as {
      ok: boolean;
      supabase: { configured: boolean; readEnabled: boolean; writeEnabled: boolean };
    };
    assert.equal(health.ok, true);
    assert.equal(health.supabase.configured, true);
    assert.equal(health.supabase.readEnabled, true);
    assert.equal(health.supabase.writeEnabled, true);

    // Public auth config & phone status
    const cfgRes = await fetch(`${base}/api/auth/config`);
    assert.equal(cfgRes.status, 200);
    const phoneStatusRes = await fetch(`${base}/api/auth/phone-status`);
    assert.equal(phoneStatusRes.status, 200);

    // Protected route rejection without JWT
    for (const protectedPath of ['/api/state', '/api/emergencies', '/api/users', '/api/analytics']) {
      const r = await fetch(`${base}${protectedPath}`);
      assert.equal(r.status, 401, `${protectedPath} must reject unauthenticated callers`);
    }

    // OTP rate limit & phone format validation
    const badOtp = await fetch(`${base}/api/auth/otp-preflight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210' }),
    });
    assert.equal(badOtp.status, 400);

    const goodOtp = await fetch(`${base}/api/auth/otp-preflight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919876543210' }),
    });
    assert.equal(goodOtp.status, 200);

    const cooldownOtp = await fetch(`${base}/api/auth/otp-preflight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919876543210' }),
    });
    assert.equal(cooldownOtp.status, 429);

    const releaseOtp = await fetch(`${base}/api/auth/otp-release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919876543210' }),
    });
    assert.equal(releaseOtp.status, 200);

    // Public SOS validation & privacy masking
    const invalidSos = await fetch(`${base}/api/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: 'Vijayawada', description: 'abc' }),
    });
    assert.equal(invalidSos.status, 400);

    const validSosRes = await fetch(`${base}/api/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'Road accident',
        severity: 'Critical',
        location: 'Vijayawada',
        description: 'Automated verification test SOS report (Simulated)',
        peopleAffected: 12,
        contact: '+919876543210',
        attachmentName: 'pixel.png',
        attachmentDataUrl:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      }),
    });
    assert.equal(validSosRes.status, 201);
    const sosPayload = (await validSosRes.json()) as {
      sos: { id: string; status: string; contactMasked: string; category: string; severity: string };
    };
    assert.equal(sosPayload.sos.status, 'Submitted');
    assert.equal(sosPayload.sos.category, 'Road accident');
    assert.equal(sosPayload.sos.severity, 'Critical');
    assert.equal(sosPayload.sos.contactMasked, '+91****3210');

    // Public Report Tracker verification (non-PII)
    const badTrack = await fetch(`${base}/api/sos/track/invalid-id`);
    assert.equal(badTrack.status, 400);

    const missingTrack = await fetch(`${base}/api/sos/track/SOS-999999`);
    assert.equal(missingTrack.status, 404);

    const trackRes = await fetch(`${base}/api/sos/track/${sosPayload.sos.id}`);
    assert.equal(trackRes.status, 200);
    const tracked = (await trackRes.json()) as { id: string; status: string; category: string; attachmentName: string };
    assert.equal(tracked.id, sosPayload.sos.id);
    assert.equal(tracked.status, 'Submitted');
    assert.equal(tracked.attachmentName, 'pixel.png');
    assert.equal((tracked as unknown as Record<string, unknown>).contactMasked, undefined, 'Tracker must not expose contact PII');

    // Invalid attachment must reject 400
    const badAttach = await fetch(`${base}/api/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'Fire',
        location: 'Chennai',
        description: 'Invalid attachment verification test',
        peopleAffected: 3,
        attachmentDataUrl: 'data:text/html;base64,PHNjcmlwdD4=',
      }),
    });
    assert.equal(badAttach.status, 400);

    console.log(`   [PASS] Express API, RBAC 401, Security Headers, OTP Rate Limit, SOS Attachment & Tracker (${sosPayload.sos.id}) passed`);
  } finally {
    server.close();
  }
}

runTests()
  .then(() => {
    console.log('ALL AUTOMATED SUITE CHECKS PASSED');
    process.exit(0);
  })
  .catch((err) => {
    console.error('TEST SUITE FAILED:', err);
    process.exit(1);
  });
