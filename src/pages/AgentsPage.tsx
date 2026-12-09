import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  CloudRain,
  Cpu,
  GitMerge,
  Navigation,
  PackageCheck,
  Play,
  Radio,
  Scale,
  Truck,
} from 'lucide-react';
import { AgentId } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const AGENT_ICONS: Record<AgentId, React.ComponentType<{ className?: string }>> = {
  'emergency-detection': Radio,
  'weather-intelligence': CloudRain,
  'supply-chain': PackageCheck,
  'route-optimisation': Navigation,
  'resource-allocation': Scale,
  'delivery-coordination': Truck,
  'master-orchestrator': Cpu,
};

export const AgentsPage: React.FC = () => {
  const { state, setState, pushToast, setActivePage } = useApp();
  const [simulatingStep, setSimulatingStep] = useState<number | null>(null);
  const [isRunningDemo, setIsRunningDemo] = useState(false);

  if (!state) return null;

  const specialistAgents = state.agents.filter((a) => a.id !== 'master-orchestrator');
  const orchestrator = state.agents.find((a) => a.id === 'master-orchestrator');

  const runVisualDemoWorkflow = async () => {
    setIsRunningDemo(true);
    try {
      for (let i = 0; i < 7; i++) {
        setSimulatingStep(i);
        await new Promise((r) => setTimeout(r, 320));
      }
      const res = await api.runSwarmSimulation({ scenario: 'vijayawada-demo', autoDispatch: false });
      setState(res.state);
      pushToast({
        title: 'Vijayawada Swarm Demo Complete',
        message: 'All 7 agents completed detection, weather scan, sourcing, routing, allocation, and plan synthesis.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Swarm Execution Error',
        message: err instanceof Error ? err.message : 'Simulation failed.',
        tone: 'error',
      });
    } finally {
      setSimulatingStep(null);
      setIsRunningDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-cyan-500/25">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Bot className="w-5 h-5 text-cyan-400" />
            <h2 className="text-xl font-bold text-white">AI Agent Control Centre (7-Agent Swarm)</h2>
            <StatusBadge label="Simulated Multi-Agent Orchestration" tone="info" />
          </div>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Watch specialized logistics agents collaborate in sequence, resolve supply/route conflicts, and publish an auditable response plan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={runVisualDemoWorkflow}
            disabled={isRunningDemo}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 transition disabled:opacity-60"
          >
            <Play className="w-4 h-4" />
            {isRunningDemo ? 'Executing 7-Agent Pipeline...' : 'Run Vijayawada Flood Demo Workflow'}
          </button>
          <button
            onClick={() => setActivePage('planner')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            Custom Prompt Planner &rarr;
          </button>
        </div>
      </div>

      {/* Visual Communication Workflow */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
              Inter-Agent Communication Pipeline
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            Sequential Triage &rarr; Parallel Risk/Stock Analysis &rarr; Orchestrator Consensus
          </span>
        </div>

        <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5 overflow-x-auto pb-2">
          {state.agents.map((agent, idx) => {
            const Icon = AGENT_ICONS[agent.id] || Bot;
            const highlighted = simulatingStep === idx;
            return (
              <React.Fragment key={agent.id}>
                <div
                  className={`flex-1 min-w-[160px] p-3 rounded-xl border transition-all ${
                    highlighted
                      ? 'bg-cyan-500/20 border-cyan-400 shadow-lg shadow-cyan-500/25 scale-[1.02]'
                      : 'bg-slate-900/80 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono-code text-cyan-400">STEP {idx + 1}</span>
                    <Icon className="w-4 h-4 text-cyan-300" />
                  </div>
                  <p className="text-xs font-semibold text-white mt-1.5 leading-snug">{agent.name}</p>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{agent.role}</p>
                </div>
                {idx < state.agents.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-cyan-500/60 shrink-0 hidden xl:block" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* 6 Specialist Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {specialistAgents.map((agent, index) => {
          const Icon = AGENT_ICONS[agent.id] || Bot;
          const isStepping = simulatingStep === index;
          return (
            <div
              key={agent.id}
              className={`glass-panel glass-panel-hover rounded-2xl p-5 flex flex-col justify-between ${
                isStepping ? 'ring-2 ring-cyan-400' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">{agent.name}</h4>
                      <p className="text-[11px] text-slate-400">{agent.role}</p>
                    </div>
                  </div>
                  <StatusBadge label={isStepping ? 'Analyzing' : agent.status} pulse={agent.status === 'Active' || isStepping} />
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Current Task</span>
                    <span className="text-slate-200 mt-0.5 block">{agent.currentTask}</span>
                  </div>
                  {agent.responsibility && (
                    <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Responsibility &amp; Input</span>
                      <span className="text-slate-300 mt-0.5 block leading-relaxed">{agent.responsibility}</span>
                      {agent.lastInputSummary && (
                        <span className="text-[11px] text-cyan-300/80 mt-1 block font-mono-code">
                          In: {agent.lastInputSummary}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Output / Result</span>
                    <span className="text-cyan-100 mt-0.5 block leading-relaxed">{agent.outputSummary}</span>
                    {agent.lastReasoning && (
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Reasoning: {agent.lastReasoning}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {agent.metricsLabel}: <b className="text-slate-200">{agent.metricsValue}</b>
                </span>
                <span>
                  Last: {new Date(agent.lastActivity).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Master Orchestrator Featured Card */}
      {orchestrator && (
        <div className="glass-panel rounded-2xl p-5 border-cyan-400/35 bg-gradient-to-r from-slate-900/90 via-cyan-950/25 to-slate-900/90">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25 shrink-0">
                <Cpu className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-white">{orchestrator.name}</h3>
                  <StatusBadge label={simulatingStep === 6 ? 'Analyzing' : orchestrator.status} pulse />
                  <span className="text-[11px] text-cyan-300 font-mono-code">
                    Confidence {orchestrator.confidenceScore}%
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{orchestrator.currentTask}</p>
                <p className="text-xs text-emerald-300 mt-1.5 font-medium">{orchestrator.outputSummary}</p>
              </div>
            </div>
            <div className="text-xs text-slate-400 shrink-0">
              {orchestrator.metricsLabel}: <b className="text-white">{orchestrator.metricsValue}</b>
            </div>
          </div>
        </div>
      )}

      {/* Real-time Activity Timeline + Latest Delivery Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-semibold text-white mb-4">Real-Time Agent Activity Timeline</h3>
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {state.agentTimeline.map((item) => (
              <div key={item.id} className="relative pl-5 pb-3 border-l border-cyan-500/25 last:pb-0">
                <span
                  className={`absolute -left-1.5 top-1 w-3 h-3 rounded-full border-2 border-[#060b16] ${
                    item.status === 'critical'
                      ? 'bg-red-500'
                      : item.status === 'warning'
                      ? 'bg-orange-400'
                      : item.status === 'success'
                      ? 'bg-emerald-400'
                      : 'bg-cyan-400'
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {item.agentName} <span className="text-cyan-400/80 font-normal">• {item.phase}</span>
                  </span>
                  <span className="text-[10px] font-mono-code text-slate-400">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{item.message}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-semibold text-white mb-3">Latest Consensus Response Summary</h3>
          {state.lastSimulationPlan ? (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-cyan-300 font-semibold">{state.lastSimulationPlan.emergencySummary.title}</span>
                  <p className="text-slate-400 mt-0.5">
                    Mode: {state.lastSimulationPlan.mode} • ID: {state.lastSimulationPlan.id}
                  </p>
                </div>
                <StatusBadge label={state.lastSimulationPlan.emergencySummary.severity} />
              </div>

              <div className="space-y-2">
                {state.lastSimulationPlan.finalResponsePlan.map((line, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-slate-200">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900/60 border border-dashed border-slate-700 text-center text-xs text-slate-400">
              Click <b>Run Vijayawada Flood Demo Workflow</b> above to generate a live 7-agent consensus delivery summary.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
