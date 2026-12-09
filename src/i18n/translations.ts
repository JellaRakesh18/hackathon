import { LanguageCode } from '../../shared/types';

export const TRANSLATIONS: Record<
  LanguageCode,
  {
    langLabel: string;
    commandCenter: string;
    subtitle: string;
    nav: Record<string, string>;
    alerts: {
      evacuationTemplate: string;
      dispatchTemplate: string;
      criticalLabel: string;
      highLabel: string;
    };
  }
> = {
  en: {
    langLabel: 'English',
    commandCenter: 'Emergency Operations Centre',
    subtitle: 'Autonomous Emergency Response & Supply Chain Logistics Swarm',
    nav: {
      dashboard: 'Command Dashboard',
      map: 'MAP (Satellite GIS)',
      planner: 'AI Mission Planner',
      agents: 'AI Agent Swarm',
      emergencies: 'Incidents & Timeline',
      sos: 'Public SOS Portal',
      fleet: 'Fleet & Smart Routes',
      inventory: 'Supply Inventory',
      suppliers: 'Suppliers',
      requests: 'Relief Requests',
      risk: 'Weather & Risk AI',
      simulation: 'Disaster Simulation',
      analytics: 'Analytics & Reports',
      notifications: 'Alert Center',
      twin: '3D Digital Twin',
      users: 'Users & Roles',
    },
    alerts: {
      evacuationTemplate:
        'URGENT SAFETY NOTICE: Move to elevated relief shelters immediately. Emergency teams are en route.',
      dispatchTemplate:
        'RELIEF DISPATCH CONFIRMED: Food, drinking water, and medical kits have been assigned to your sector.',
      criticalLabel: 'CRITICAL',
      highLabel: 'HIGH',
    },
  },
  te: {
    langLabel: 'తెలుగు',
    commandCenter: 'అత్యవసర కార్యకలాపాల కేంద్రం',
    subtitle: 'స్వయంచాలక అత్యవసర స్పందన & సరఫరా లాజిస్టిక్స్ వ్యవస్థ',
    nav: {
      dashboard: 'కమాండ్ డాష్‌బోర్డ్',
      map: 'మ్యాప్ (శాటిలైట్ GIS)',
      planner: 'AI మిషన్ ప్లానర్',
      agents: 'AI ఏజెంట్ స్వార్మ్',
      emergencies: 'సంఘటనలు & టైమ్‌లైన్',
      sos: 'పబ్లిక్ SOS పోర్టల్',
      fleet: 'వాహనాలు & రూట్లు',
      inventory: 'సరఫరా నిల్వలు',
      suppliers: 'సరఫరాదారులు',
      requests: 'సహాయ అభ్యర్థనలు',
      risk: 'వాతావరణం & రిస్క్ AI',
      simulation: 'విపత్తు సిమ్యులేషన్',
      analytics: 'విశ్లేషణ & నివేదికలు',
      notifications: 'అలర్ట్ సెంటర్',
      twin: '3D డిజిటల్ ట్విన్',
      users: 'వినియోగదారులు & పాత్రలు',
    },
    alerts: {
      evacuationTemplate:
        'అత్యవసర హెచ్చరిక: దయచేసి వెంటనే సురక్షిత ఎత్తైన సహాయ శిబిరాలకు తరలివెళ్ళండి. రెస్క్యూ బృందాలు వస్తున్నాయి.',
      dispatchTemplate:
        'సహాయ సామగ్రి పంపిణీ: ఆహారం, తాగునీరు మరియు వైద్య కిట్లు మీ ప్రాంతానికి బయలుదేరాయి.',
      criticalLabel: 'అత్యంత తీవ్రమైన',
      highLabel: 'అధికం',
    },
  },
  hi: {
    langLabel: 'हिन्दी',
    commandCenter: 'आपातकालीन संचालन केंद्र',
    subtitle: 'स्वायत्त आपातकालीन प्रतिक्रिया और आपूर्ति लॉजिस्टिक्स प्रणाली',
    nav: {
      dashboard: 'कमांड डैशबोर्ड',
      map: 'मैप (सैटेलाइट GIS)',
      planner: 'AI मिशन प्लानर',
      agents: 'AI एजेंट स्वार्म',
      emergencies: 'घटनाएं और टाइमलाइन',
      sos: 'पब्लिक SOS पोर्टल',
      fleet: 'वाहन और स्मार्ट रूट',
      inventory: 'आपूर्ति इन्वेंटरी',
      suppliers: 'आपूर्तिकर्ता',
      requests: 'राहत अनुरोध',
      risk: 'मौसम और जोखिम AI',
      simulation: 'आपदा सिमुलेशन',
      analytics: 'विश्लेषण और रिपोर्ट',
      notifications: 'अलर्ट केंद्र',
      twin: '3D डिजिटल ट्विन',
      users: 'उपयोगकर्ता और भूमिकाएं',
    },
    alerts: {
      evacuationTemplate:
        'तत्काल सुरक्षा सूचना: कृपया तुरंत ऊंचे सुरक्षित राहत शिविरों में जाएं। बचाव दल रास्ते में हैं।',
      dispatchTemplate:
        'राहत सामग्री रवाना: भोजन, पेयजल और चिकित्सा किट आपके क्षेत्र के लिए भेज दिए गए हैं।',
      criticalLabel: 'अत्यंत गंभीर',
      highLabel: 'उच्च',
    },
  },
};
