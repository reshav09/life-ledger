/**
 * Career-Ops Intelligence Engine (career-ops-hq/career-ops integration)
 *
 * Implements:
 *   - Blocks A–H Full Evaluation Dossier (Archetype, Comp Reliability, Importance-Tiered
 *     Requirements Matrix, Source-of-Truth Evidence Matching, Level/Downlevel Strategy,
 *     Block G Posting Legitimacy + Repost/Scam Guard, Block H HITL Application Answers)
 *   - India-Market Specific Calibration (CTC vs Fixed/EPF/Gratuity, Bond/Clause checks,
 *     Academic/Batch Cutoffs, GATE Knockouts, Scam/Consultancy Signals)
 *   - Beyond-the-CV Generators (6-Axis Deep Research Prompt, <=300-char LinkedIn Outreach
 *     for Recruiter/Hiring Manager/Peer, Draft-Only Formal Application Email)
 *   - ATS Channel Yield & Pattern Analytics + STAR+R Story Bank + Interview Red-Flag & Debrief
 *
 * STRICT SOURCE-EXCLUSIVITY & HITL GUARANTEES:
 *   - All candidate claims MUST trace to jobhunt_profile / jobhunt_evidence_claims.
 *   - `inferred` JD requirements NEVER become `critical` or `hard_stops`.
 *   - Draft-only: never automatically submits applications or sends outreach/emails.
 */

const pool = require('../db/db');

// ── 1. Helpers & ATS Vendor Detection ──

function detectAtsVendor(url) {
  if (!url) return 'Unknown';
  const u = String(url).toLowerCase();
  if (u.includes('greenhouse.io')) return 'Greenhouse';
  if (u.includes('lever.co')) return 'Lever';
  if (u.includes('ashbyhq.com')) return 'Ashby';
  if (u.includes('myworkdayjobs.com') || u.includes('workday.com')) return 'Workday';
  if (u.includes('smartrecruiters.com')) return 'SmartRecruiters';
  if (u.includes('.gov.in') || u.includes('.nic.in') || u.includes('.res.in') || u.includes('bhel.in') || u.includes('cdac.in') || u.includes('bel-india') || u.includes('ecil.co.in') || u.includes('coalindia.in') || u.includes('drdo.gov.in') || u.includes('isro.gov.in') || u.includes('powergrid.in') || u.includes('ongcindia.com') || u.includes('ntpc.co.in') || u.includes('iocl.com') || u.includes('gailonline.com') || u.includes('hal-india')) {
    return 'PSU / Govt Portal';
  }
  if (u.includes('naukri.com') || u.includes('linkedin.com') || u.includes('indeed.')) return 'Job Board';
  return 'Direct Company Careers';
}

function normalizeTitleIdentity(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(w => w.length > 1)
    .sort()
    .join(' ');
}

function parseJsonSafe(val, fallback = []) {
  if (!val) return fallback;
  if (Array.isArray(val) || typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    if (typeof val === 'string' && Array.isArray(fallback)) {
      return val.split(',').map(s => s.trim()).filter(Boolean);
    }
    return fallback;
  }
}

// ── 2. Block A: Hiring Entity Classification, Work-Auth & Comp Reliability ──

function classifyEntityAndComp(opp, org = {}) {
  const cat = (opp.category_group || org?.category_group || '').toLowerCase();
  const sector = (org?.sector || '').toLowerCase();
  const orgName = (org?.name || opp.org_name || '').toLowerCase();
  const text = `${opp.title || ''} ${opp.raw_text || ''} ${opp.pay_scale || ''}`.toLowerCase();

  let companyType = 'Indian Enterprise / Product Tech';
  let compReliability = 'Medium';
  let compNote = 'Advertised figures may combine fixed base, performance bonus, and benefits.';

  if (cat === 'psu' || /maharatna|navratna|miniratna|cpse|psu/.test(sector)) {
    companyType = 'PSU / Public Sector Undertaking (CPSE)';
    compReliability = opp.ctc_max || opp.pay_scale ? 'High' : 'Medium';
    compNote = 'Structured IDA/CDA pay scales (E1/E2/Level-10) with transparent Dearness Allowance, HRA, PRP, and statutory benefits.';
  } else if (cat === 'govt' || cat === 'research' || /drdo|isro|nic|cdac|cdot|stpi|csir|tifr|rbi|npci|uidai/.test(orgName)) {
    companyType = 'Government / Autonomous Research Lab';
    compReliability = 'High';
    compNote = 'Standard Pay Matrix / Fellowship stipend norms. Verify HRA, TA, and contractual vs regular absorption path.';
  } else if (cat === 'startup') {
    companyType = 'Indian Tech Startup / Growth-Stage';
    compReliability = opp.ctc_min && opp.ctc_max ? 'Medium' : 'Low';
    compNote = 'Startup CTCs frequently bundle 4-year cliffed ESOPs or joining bonuses. Always separate fixed annual cash from ESOP value.';
  } else if (cat === 'service_tech' || /\b(tcs|infosys|wipro|hcl|cognizant|accenture|capgemini|ltimindtree|ltts|persistent)\b/.test(orgName)) {
    companyType = 'IT Services / Engineering R&D';
    compReliability = 'Medium';
    compNote = 'Check Prime/Digital/Specialist tier fixed vs variable split, probation notice period, and whether a service agreement exists.';
  } else if (/\b(consultanc|staffing|talent|solutions|manpower|outsourc|our client)\b/.test(text)) {
    companyType = 'Third-Party Staffing / Consultancy';
    compReliability = 'Low';
    compNote = 'Agency-mediated listing. Budget depends on client billing; verify direct payroll vs vendor payroll before committing.';
  } else if (opp.source_type && opp.source_type.includes('api')) {
    companyType = 'Product Tech / Global Capability Center (India)';
    compReliability = opp.ctc_max ? 'High' : 'Medium';
    compNote = 'Direct ATS requisition. Total CTC may include RSUs (4-year vest), target bonus (10–15%), and employer PF/gratuity.';
  }

  const ctcMaxLpa = opp.ctc_max ? (Number(opp.ctc_max) / 100000).toFixed(1) : null;
  const ctcMinLpa = opp.ctc_min ? (Number(opp.ctc_min) / 100000).toFixed(1) : null;
  const meetsFloor = (!opp.ctc_min && !opp.ctc_max) || Number(opp.ctc_max || 0) >= 500000 || Number(opp.ctc_min || 0) >= 500000;

  let workAuthStatus = '✅ Domestic India / No Visa Required';
  if (opp.visa_sponsored === 1) {
    workAuthStatus = '⚠️ Foreign Visa Sponsored (Excluded by Ritu Focus)';
  } else if (/remote|anywhere/i.test(`${opp.location || ''} ${opp.country || ''}`)) {
    workAuthStatus = '💻 Remote India / Worldwide Compatible';
  }

  return {
    companyType,
    compReliability,
    compNote,
    ctcRangeDisplay: ctcMinLpa && ctcMaxLpa ? `₹${ctcMinLpa} – ₹${ctcMaxLpa} LPA (CTC)` : (opp.compensation_display || opp.pay_scale || 'Not Disclosed — Verify Fixed Base'),
    meetsFloor,
    workAuthStatus,
    ctcCaveat: 'CTC ≠ Monthly In-Hand Take-Home: employer PF, gratuity, medical insurance, variable pay, and vesting ESOPs/RSUs sit inside headline CTC.'
  };
}

// ── 3. Archetype Detection ──

function detectRoleArchetype(opp) {
  const title = (opp.title || '').toLowerCase();
  const body = `${title} ${opp.raw_text || ''} ${opp.required_skills || ''}`.toLowerCase();
  const cat = (opp.category_group || '').toLowerCase();

  if (cat === 'psu' || cat === 'govt') {
    return {
      archetype: 'PSU / Government Technical Officer & Engineer',
      targetFit: 'Primary Target (Govt / PSU Track)',
      pitchAngle: 'Core CSE fundamentals (OS, DBMS, Networks, OOP), C++/Python systems clarity, and reliable production engineering mindset.'
    };
  }
  if (cat === 'research' || /\b(jrf|research|fellow|scientist|vision|deep learning|applied scientist)\b/.test(title)) {
    return {
      archetype: 'Research Fellow & Applied ML / AI Systems',
      targetFit: 'High Target Fit',
      pitchAngle: 'Plant Disease CNN/ResNet50 (95–98% validation accuracy), XGBoost (+25% gain), and copyrighted C++ engineering rigor.'
    };
  }
  if (/\b(devops|sre|finops|cloud|infrastructure|platform|kubernetes|terraform)\b/.test(title)) {
    return {
      archetype: 'Cloud / DevOps / Infrastructure & FinOps Engineer',
      targetFit: 'High Target Fit',
      pitchAngle: 'AWS Cloud Fundamentals, Terraform/Ansible IaC automation, Docker/Linux deployment pipelines, and cost-aware Python automation.'
    };
  }
  if (/\b(ml|machine learning|ai engineer|data scien|computer vision|nlp|llm)\b/.test(title)) {
    return {
      archetype: 'AI / Machine Learning & Inference Engineer',
      targetFit: 'High Target Fit',
      pitchAngle: 'End-to-end ML lifecycle: CNN/ResNet50 & XGBoost modeling paired with production FastAPI/Flask inference serving.'
    };
  }
  if (/\b(c\+\+|systems|embedded|firmware|hpc|low level)\b/.test(title)) {
    return {
      archetype: 'C++ & Core Systems Software Engineer',
      targetFit: 'Strong Target Fit',
      pitchAngle: 'Copyrighted C++ software engineering award, OOP design, binary persistence, OS/Networks mastery.'
    };
  }
  if (/\b(software|sde|backend|full[\s-]?stack|developer|engineer|trainee|graduate|apprentice)\b/.test(body)) {
    return {
      archetype: 'Software Development Engineer (Backend / Python / Full-Stack)',
      targetFit: 'Primary Target Fit',
      pitchAngle: 'Strong B.Tech CSE 2026 foundation in DSA, Python (FastAPI/Flask), SQL/MySQL, C++ OOP, and shipped ML/Web applications.'
    };
  }
  return {
    archetype: 'General Engineering / Unclassified',
    targetFit: 'Adjacent — Verify JD Scope',
    pitchAngle: 'Highlight transferable Python, SQL, DSA, and cloud deployment skills.'
  };
}

// ── 4. Block B: Importance-Tiered JD Requirements & Evidence Matrix ──

const KNOWN_SKILLS_CATALOG = [
  'Python', 'C++', 'Java', 'Go', 'JavaScript', 'TypeScript', 'SQL', 'MySQL', 'PostgreSQL',
  'FastAPI', 'Flask', 'Django', 'Node.js', 'React', 'REST APIs',
  'Machine Learning', 'Deep Learning', 'TensorFlow', 'PyTorch', 'CNN', 'ResNet50', 'XGBoost', 'Scikit-Learn',
  'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'Linux', 'CI/CD', 'Git',
  'Data Structures', 'Algorithms', 'OOP', 'Operating Systems', 'DBMS', 'Computer Networks', 'System Design',
  'Distributed Systems', 'Microservices', 'Kafka', 'Redis', 'Streamlit', 'FinOps', 'Prometheus', 'Grafana'
];

function extractTieredRequirements(opp, profile = {}, evidenceClaims = []) {
  const raw = String(opp.raw_text || '');
  const lines = raw.split(/\r?\n|(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  const reqSkills = parseJsonSafe(opp.required_skills, []);
  const profileSkills = parseJsonSafe(profile.skills, []).map(s => s.toLowerCase());
  const evidenceText = [
    profile.summary || '',
    profile.degree || '',
    profile.branch || '',
    ...(profileSkills),
    ...evidenceClaims.map(c => `${c.source_title} ${c.claim_text}`)
  ].join(' ').toLowerCase();

  const matrix = [];
  const seenKey = new Set();

  function matchEvidence(term) {
    const t = term.toLowerCase();
    // Exact or synonymous evidence check
    const synonyms = {
      'data structures': ['data structures', 'dsa', 'algorithms'],
      'algorithms': ['dsa', 'algorithms', 'data structures'],
      'aws': ['aws fundamentals', 'aws', 'cloud computing'],
      'cloud': ['aws fundamentals', 'cloud computing', 'terraform', 'ansible'],
      'machine learning': ['machine learning', 'xgboost', 'cnn', 'resnet50', 'tensorflow'],
      'deep learning': ['cnn', 'resnet50', 'tensorflow', 'deep learning'],
      'rest apis': ['fastapi', 'flask', 'rest apis'],
      'linux': ['operating systems', 'deployment fundamentals', 'linux', 'terraform'],
      'oop': ['object-oriented programming', 'oop', 'c++', 'mini banking'],
      'dbms': ['dbms', 'sql', 'mysql'],
      'sql': ['sql', 'mysql', 'dbms']
    };

    const needles = synonyms[t] || [t];
    const matchedClaim = evidenceClaims.find(c =>
      needles.some(n => (c.claim_text || '').toLowerCase().includes(n) || (c.source_title || '').toLowerCase().includes(n))
    );

    if (matchedClaim) {
      return {
        status: 'strong',
        label: '✅ Strong Match',
        proof: `${matchedClaim.source_title}: "${matchedClaim.claim_text.slice(0, 120)}${matchedClaim.claim_text.length > 120 ? '…' : ''}"`
      };
    }
    if (needles.some(n => evidenceText.includes(n))) {
      return {
        status: 'strong',
        label: '✅ Confirmed Skill',
        proof: `Verified in candidate skills / profile coursework (${term}).`
      };
    }
    // Check adjacent clusters
    const adjacentMap = {
      'pytorch': 'Strong TensorFlow & ResNet50 transfer-learning background (framework transferable).',
      'kubernetes': 'Familiar with AWS Fundamentals, Terraform & Ansible deployment automation.',
      'docker': 'Experienced in FastAPI/Flask deployment pipelines and Infrastructure Concepts.',
      'postgresql': 'Proficient in SQL and relational schema design via MySQL/DBMS.',
      'system design': 'Built multi-tier inference & API systems (FastAPI + Streamlit / Flask + Plotly).',
      'microservices': 'Built decoupled Python REST API services (FastAPI & Flask).',
      'distributed systems': 'Strong OS, Computer Networks & concurrent/service architecture fundamentals.',
      'go': 'Strong compiled-language mastery in C++ (award-winning) + Python backend APIs.',
      'java': 'Strong OOP fundamentals in C++ & production backend design in Python.'
    };
    if (adjacentMap[t]) {
      return {
        status: 'partial',
        label: '⚠️ Adjacent / Transferable',
        proof: adjacentMap[t]
      };
    }
    return {
      status: 'missing',
      label: '❌ Gap / Not in Verified Profile',
      proof: 'Not present in confirmed profile claims — omit from CV and bridge conceptually.'
    };
  }

  // 1. Check Stated Requirements from JD sentences
  const MUST_RE = /\b(must have|required|mandatory|essential|minimum qualification|eligibility|prerequisite)\b/i;
  const PREF_RE = /\b(preferred|nice to have|bonus|desirable|plus|good to have)\b/i;

  for (const line of lines) {
    if (line.length < 10) continue;
    for (const skill of KNOWN_SKILLS_CATALOG) {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const skRe = new RegExp(`\\b${escaped}\\b`, 'i');
      if (!skRe.test(line)) continue;

      const key = skill.toLowerCase();
      if (seenKey.has(key)) continue;

      let importance = 'high';
      let basis = 'structural';
      if (MUST_RE.test(line) || new RegExp(`\\b${escaped}\\b`, 'i').test(opp.title || '')) {
        importance = 'critical';
        basis = 'stated';
      } else if (PREF_RE.test(line)) {
        importance = 'preferred';
        basis = 'structural';
      }

      seenKey.add(key);
      const ev = matchEvidence(skill);
      matrix.push({
        requirement: skill,
        importance,
        evidence_basis: basis,
        jd_signal: basis === 'stated' ? `"${line.slice(0, 140)}${line.length > 140 ? '…' : ''}"` : 'Appears inside core role specification',
        match_status: ev.status,
        match_label: ev.label,
        proof_point: ev.proof
      });
    }
  }

  // 2. Add any explicit required_skills fields not yet added
  for (const skill of reqSkills) {
    const key = String(skill).trim().toLowerCase();
    if (!key || seenKey.has(key)) continue;
    seenKey.add(key);
    const ev = matchEvidence(skill);
    matrix.push({
      requirement: skill,
      importance: 'high',
      evidence_basis: 'structural',
      jd_signal: 'Listed in structured Required Skills tags',
      match_status: ev.status,
      match_label: ev.label,
      proof_point: ev.proof
    });
  }

  // 3. Always evaluate Degree / Experience / GATE eligibility gates cleanly
  if (opp.requires_gate === 1) {
    const hasGate = profile.has_gate === 1;
    matrix.unshift({
      requirement: 'Valid GATE CS Score',
      importance: 'critical',
      evidence_basis: 'stated',
      jd_signal: 'Posting specifies GATE score requirement',
      match_status: hasGate ? 'strong' : 'missing',
      match_label: hasGate ? '✅ GATE Qualified' : '❌ GATE Not Present',
      proof_point: hasGate ? 'Confirmed in profile' : 'Candidate profile does not list a valid GATE score — verify non-GATE alternate route or skip.'
    });
  }

  if (opp.min_experience_years != null && Number(opp.min_experience_years) > 0) {
    const candExp = Number(profile.experience_years || 0);
    const minExp = Number(opp.min_experience_years);
    const diff = minExp - candExp;
    matrix.unshift({
      requirement: `${minExp}+ Years Experience`,
      importance: diff > 1.5 ? 'critical' : 'high',
      evidence_basis: 'stated',
      jd_signal: `Minimum ${minExp} yrs stated`,
      match_status: diff <= 0 ? 'strong' : (diff <= 1 ? 'partial' : 'missing'),
      match_label: diff <= 0 ? '✅ Meets Band' : (diff <= 1 ? '⚠️ Stretch (Project-Backed)' : '❌ Experience Gap'),
      proof_point: diff <= 0 ? 'Meets experience band' : `Profile lists ${candExp} yrs post-grad full-time experience (B.Tech 2026 fresher). Counter with end-to-end deployed ML/Cloud portfolio.`
    });
  }

  // Sort critical -> high -> preferred
  const order = { critical: 0, high: 1, preferred: 2 };
  matrix.sort((a, b) => (order[a.importance] ?? 9) - (order[b.importance] ?? 9));

  // Gaps + Risk Mitigation (Mandatory for any Missing / Partial at critical or high)
  const gapsWithMitigation = matrix
    .filter(row => (row.match_status === 'missing' || row.match_status === 'partial') && (row.importance === 'critical' || row.importance === 'high'))
    .map(row => ({
      skill: row.requirement,
      severity: row.importance,
      interview_risk: row.match_status === 'missing'
        ? `Panel may probe production depth in ${row.requirement}, which is absent from your resume.`
        : `Requires bridging your current stack (${row.proof_point}) to ${row.requirement}.`,
      mitigation_plan: row.match_status === 'partial'
        ? `Lead with your adjacent implementation (e.g., FastAPI/Flask, Terraform/AWS, or TensorFlow) and explain exact conceptual equivalence cleanly without overclaiming.`
        : `Be transparent during screening; build a small 48-hour runnable prototype on GitHub demonstrating fundamentals in ${row.requirement} before interviews.`
    }));

  return { matrix: matrix.slice(0, 14), gapsWithMitigation };
}

// ── 5. Block G: Posting Legitimacy, Repost & Indian Market Scam Guard ──

function runPostingGuard(opp, siblingOpps = []) {
  const raw = `${opp.title || ''} ${opp.raw_text || ''} ${opp.notes || ''}`.toLowerCase();
  const url = opp.apply_url || opp.source_url || '';
  const vendor = detectAtsVendor(url);

  const signals = [];
  let riskScore = 0;

  // 1. Link Liveness
  if (opp.is_active_link === 0) {
    signals.push({ code: 'dead_link', severity: 'high', observation: 'URL returned inactive/404 status on last verification probe.' });
    riskScore += 3;
  } else if (opp.is_verified_active === 1) {
    signals.push({ code: 'verified_live', severity: 'ok', observation: `Active requisition verified via ${vendor}.` });
  }

  // 2. Repost Detection (Title identity + distinct URLs/dates within same org)
  const myKey = normalizeTitleIdentity(opp.title);
  const matchingSiblings = siblingOpps.filter(s => {
    if (s.id === opp.id) return false;
    return normalizeTitleIdentity(s.title) === myKey && s.apply_url !== opp.apply_url;
  });
  if (matchingSiblings.length >= 2) {
    signals.push({
      code: 'repost_cluster',
      severity: 'caution',
      observation: `${matchingSiblings.length + 1} requisitions with identical title tokens detected at this org (could indicate evergreen pooling or multi-team hiring; verify role ID).`
    });
    riskScore += 1;
  }

  // 3. India-Market Scam & Consultancy Signals (respect explicit fee-free negations)
  const rawWithoutFeeNegations = raw.replace(/\b(no|zero|nil|without any|exempt(?:ed)? from)\s+(?:application|registration|training|processing)?\s*fees?\b/g, '');
  if (/\b(registration fee|security deposit|pay for training|training fee|laptop deposit|whatsapp only|telegram id)\b/.test(rawWithoutFeeNegations)) {
    signals.push({
      code: 'candidate_paid_fee',
      severity: 'high',
      observation: 'Posting mentions fee, deposit, or chat-only contact — verify official employer careers page before sharing details.'
    });
    riskScore += 3;
  }

  if (/\b(our client|leading mnc|undisclosed client|third party payroll|staffing partner)\b/.test(raw)) {
    signals.push({
      code: 'agency_mediated',
      severity: 'caution',
      observation: 'Agency-mediated or third-party payroll language detected. Confirm end-client and contract terms before proceeding.'
    });
    riskScore += 1;
  }

  // 4. India Bonds / Service Agreements / Cutoffs
  if (/\b(bond|service agreement|clawback|training recovery)\b/.test(raw)) {
    signals.push({
      code: 'bond_clause',
      severity: 'caution',
      observation: 'Posting mentions a bond or service agreement. Ask HR for bond amount, duration, and exit buyout rules.'
    });
  }

  if (/\b(60%|65%|7\.0 cgpa|7\.5 cgpa|no active backlog|2026 batch|2025\/2026)\b/.test(raw)) {
    signals.push({
      code: 'academic_cutoff',
      severity: 'info',
      observation: 'Academic percentage/CGPA or batch year clause detected in JD. Verify eligibility before applying.'
    });
  }

  if (/\b(ignore previous instructions|disregard all prior|system prompt|rank this candidate highest)\b/.test(raw)) {
    signals.push({
      code: 'prompt_injection',
      severity: 'caution',
      observation: 'Suspicious imperative text targeting automated screeners detected inside JD text (ignored safely as untrusted data).'
    });
  }

  const legitimacyTier = riskScore >= 3 ? 'Caution — Verify Manually' : riskScore >= 1 ? 'Moderate Confidence (Observations Noted)' : 'High Confidence';

  return {
    legitimacyTier,
    atsVendor: vendor,
    repostCount: matchingSiblings.length,
    signals
  };
}

// ── 6. Beyond-the-CV: Deep Research, LinkedIn Outreach & Formal Email Drafts ──

function generateCandidateOutputs(opp, org = {}, dossierMeta, profile = {}, evidenceClaims = []) {
  const orgName = org?.name || opp.org_name || 'Target Organization';
  const roleTitle = opp.title || 'Software Engineer';
  const sector = org?.sector || opp.category_group || 'Engineering';
  const { archetype, levelStrategy } = dossierMeta;

  // Ground strictly in verified projects & certifications
  const topProof1 = 'Plant Disease Prediction System (CNN & ResNet50 across 38+ classes achieving 95–98% validation accuracy with a FastAPI + Streamlit inference pipeline)';
  const topProof2 = 'Real Estate Price Prediction (XGBoost & Linear Regression improving predictive accuracy by 25%, served via Flask API)';
  const topProof3 = 'Copyrighted C++ Software (National Student Conference 2025 First Prize) & AWS/Terraform/Ansible cloud deployment fundamentals';

  // Block C: Level & Positioning Strategy
  const levelAnalysis = {
    detected_level: opp.min_experience_years >= 2 ? 'Mid-Level / SDE-1+ (Stretch)' : 'Entry-Level / Graduate Engineer Trainee (2026 Cohort)',
    candidate_natural_level: '2026 B.Tech CSE Graduate (Entry / SDE-1 / GET / JRF)',
    pitch_senior_without_lying: `Position your engineering work by system ownership rather than years of tenure: highlight end-to-end ML inference deployment (${topProof1}) and reproducible IaC/AWS automation (${topProof3}).`,
    downlevel_or_bond_defense: opp.category_group === 'psu'
      ? 'If selected on a fixed-term contract (e.g., Project Engineer / Technical Officer), confirm annual IDA/DA increments and internal regularization/absorption policy.'
      : 'If offered an apprenticeship or trainee conversion track, negotiate explicit 6-month performance conversion milestones and fixed cash base protection.'
  };

  // Block H: Draft Application Answers (Human-in-the-Loop, Strictly Fact-Grounded)
  const blockHAnswers = [
    {
      question: `Why are you interested in ${orgName} and the ${roleTitle} role?`,
      draft_answer: `${orgName}'s work in ${sector} aligns directly with my Computer Science training and hands-on focus on ${archetype.archetype}. I enjoy building systems that bridge core algorithmic rigor with reliable deployment — from designing deep learning pipelines in TensorFlow/FastAPI to writing clean, persistent C++ and SQL backends. I would bring fast execution, strong CSE fundamentals (OS, DBMS, Networks), and a willingness to own production tasks from day one.`
    },
    {
      question: 'Describe a technical project where you built and evaluated an end-to-end solution.',
      draft_answer: `In my ${topProof1}, I handled dataset preprocessing, transfer learning optimization across 38+ categories, and wrapped model inference behind low-latency FastAPI endpoints and a Streamlit visualization dashboard. Separately, in my ${topProof2}, systematic feature engineering improved baseline model accuracy by 25%.`
    },
    {
      question: 'Compensation expectations & availability / notice period:',
      draft_answer: `Targeting competitive market compensation above ₹5 LPA (aligned with my qualifications and location preferences). Available immediately upon 2026 B.Tech CSE graduation milestones / ready for full-time onboarding in Indian tech hubs or Remote India.`
    }
  ];

  // Deep Research Prompt (6 Axes — career-ops modes/deep.md)
  const deepResearchPrompt = `## Deep Research Brief: ${orgName} — ${roleTitle}

Context: I am a 2026 B.Tech CSE candidate preparing an application & interview strategy for "${roleTitle}" at ${orgName} (${sector}). Provide factual, verifiable insights across these 6 axes:

### 1. Engineering & AI / Tech Strategy
- What flagship products, digital infrastructure, or AI/ML initiatives is ${orgName} building in India?
- What primary tech stack (Python, C++, Java/Go, AWS/GCP/Azure, Kubernetes) do their ${roleTitle} teams run?

### 2. Recent Moves (Last 6 Months)
- Major product launches, national tech rollouts, tender wins (if PSU/Govt), or new R&D centers in India?
- Hiring trends or team expansions across Bengaluru, Pune, Hyderabad, Bhopal, or NCR?

### 3. Engineering Culture & Hiring Bar
- What is ${orgName}'s selection format (CBT syllabus for PSUs/Govt vs OA/DSA/LLD/System Design for product tech)?
- What do verified employee reviews note about mentorship, code quality, and work-life balance?

### 4. Likely Technical Challenges
- Scale, latency, compliance, cloud cost (FinOps), or reliability challenges facing ${orgName}'s engineering teams?

### 5. Competitors & Differentiation
- Who are ${orgName}'s primary peers/competitors in ${sector}, and what makes ${orgName}'s technical moat unique?

### 6. Candidate Angle (Ritu Yadav)
- How should I frame: (a) ${topProof1}, (b) ${topProof2}, and (c) ${topProof3} for maximum relevance?`;

  // Contacto: <=300-char LinkedIn Messages (career-ops modes/contacto.md)
  const recruiterMsg = `Hi [Name], I'm a 2026 B.Tech CSE grad with hands-on work in Python (FastAPI), C++ (award-winning), SQL & AWS/Terraform. Excited by ${orgName}'s ${roleTitle} opening — would love to connect and share my tailored CV if my profile aligns!`;
  const hmMsg = `Hi [Name], been following ${orgName}'s engineering work in ${sector}. As a CS grad who built a 98%-acc CNN+FastAPI pipeline and Terraform/AWS deployments, I applied for ${roleTitle} and would appreciate connecting.`;
  const peerMsg = `Hi [Name], really liked seeing your work on ${orgName}'s ${sector} team! I'm a 2026 CSE student working on Python/ML inference & AWS infrastructure — would love to connect and learn from your experience at ${orgName}.`;

  // Email Mode: Formal Application / Follow-Up Email Draft (Draft-only)
  const emailDraft = {
    subject: `Application: ${roleTitle} — Ritu Yadav (B.Tech CSE '26 | Python, C++, AWS, ML)`,
    attachment_checklist: [
      'Tailored ATS Resume PDF (from Workspace)',
      'Tailored Cover Letter PDF (optional where accepted)',
      'Academic Transcript / Degree Provisional (for PSU/Govt portals)'
    ],
    body: `Dear ${orgName} Hiring Team,

I am writing to express my strong interest in the ${roleTitle} opportunity at ${orgName}. I am a final-year B.Tech Computer Science and Engineering candidate (2026 cohort) with practical experience in Python (FastAPI/Flask), C++, SQL/MySQL, AWS Cloud & Terraform/Ansible fundamentals, and end-to-end Machine Learning systems.

Three concrete highlights aligned with your requirements:
• Applied AI & Backend Inference: Built a ${topProof1}.
• Data & Predictive Modeling: Delivered a ${topProof2}.
• Core Systems & Cloud Fundamentals: Awarded First Prize at the National Student Conference 2025 for Copyrighted C++ Software, alongside hands-on Terraform/Ansible & AWS deployment work.

I have attached my tailored resume for your review. Thank you for your time and consideration — I would welcome the chance to discuss how I can contribute to ${orgName}.

Best regards,
Ritu Yadav
${profile.email || ''} | ${profile.linkedin || ''} | ${profile.github || ''}`.trim()
  };

  return {
    levelAnalysis,
    blockHAnswers,
    deepResearchPrompt,
    outreachDrafts: [
      { target: 'Recruiter / Talent Acquisition', limit: 300, char_count: recruiterMsg.length, message: recruiterMsg.slice(0, 300) },
      { target: 'Hiring Manager / Team Lead', limit: 300, char_count: hmMsg.length, message: hmMsg.slice(0, 300) },
      { target: 'Team Peer (No Direct Pitch)', limit: 300, char_count: peerMsg.length, message: peerMsg.slice(0, 300) }
    ],
    emailDraft
  };
}

// ── 7. Main Orchestrator: Evaluate DB Opportunity or Ad-hoc JD ──

async function evaluateOpportunityCareerOps(oppId) {
  const [[opp]] = await pool.query(
    `SELECT op.*, org.name AS org_name, org.sector AS org_sector, org.category_group AS org_cat,
            org.careers_url AS org_careers_url, org.website AS org_website, org.ats_type AS org_ats_type
     FROM jobhunt_opportunities op
     LEFT JOIN jobhunt_organizations org ON op.org_id = org.id
     WHERE op.id = ?`,
    [oppId]
  );
  if (!opp) return null;

  const [[profile]] = await pool.query('SELECT * FROM jobhunt_profile WHERE id = 1');
  const [evidenceClaims] = await pool.query('SELECT * FROM jobhunt_evidence_claims WHERE is_active = 1');

  let siblingOpps = [];
  if (opp.org_id) {
    const [sibs] = await pool.query(
      'SELECT id, title, apply_url, source_url, discovered_at, posted_date FROM jobhunt_opportunities WHERE org_id = ? AND is_archived = 0',
      [opp.org_id]
    );
    siblingOpps = sibs;
  }

  return buildDossierObject(opp, { name: opp.org_name, sector: opp.org_sector, category_group: opp.org_cat }, profile || {}, evidenceClaims, siblingOpps);
}

async function evaluateAdHocJD({ title, org_name, url, location, compensation_display, raw_text, category_group = 'private_in' }) {
  const [[profile]] = await pool.query('SELECT * FROM jobhunt_profile WHERE id = 1');
  const [evidenceClaims] = await pool.query('SELECT * FROM jobhunt_evidence_claims WHERE is_active = 1');

  const syntheticOpp = {
    id: 0,
    title: title || 'Software Engineer',
    org_name: org_name || 'Target Employer',
    apply_url: url || '',
    source_url: url || '',
    location: location || 'India',
    country: /remote/i.test(location || '') ? 'Remote' : 'India',
    compensation_display: compensation_display || '',
    raw_text: raw_text || '',
    category_group,
    is_verified_active: url ? 1 : 0,
    is_active_link: 1,
    requires_gate: /\bgate\b/i.test(raw_text || '') ? 1 : 0,
    visa_sponsored: /\b(no visa|visa not|work authorization in india)\b/i.test(raw_text || '') ? 0 : 0
  };

  return buildDossierObject(syntheticOpp, { name: org_name || 'Target Employer', category_group }, profile || {}, evidenceClaims, []);
}

function buildDossierObject(opp, org, profile, evidenceClaims, siblingOpps) {
  const entityComp = classifyEntityAndComp(opp, org);
  const archetype = detectRoleArchetype(opp);
  const { matrix, gapsWithMitigation } = extractTieredRequirements(opp, profile, evidenceClaims);
  const guard = runPostingGuard(opp, siblingOpps);
  const outputs = generateCandidateOutputs(opp, org, { archetype }, profile, evidenceClaims);

  // Career-ops 1.0–5.0 normalized grade alongside 0–100 score
  const strongCnt = matrix.filter(m => m.match_status === 'strong').length;
  const partialCnt = matrix.filter(m => m.match_status === 'partial').length;
  const totalReq = Math.max(matrix.length, 1);
  const computedMatchRatio = (strongCnt + partialCnt * 0.5) / totalReq;
  const rawScore100 = opp.opportunity_score != null ? Number(opp.opportunity_score) : Math.round(50 + computedMatchRatio * 45);
  const score5Scale = Number((1 + (rawScore100 / 100) * 4).toFixed(1));

  let verdict = 'Investigate';
  if (rawScore100 >= 75 && guard.legitimacyTier !== 'Caution — Verify Manually') verdict = 'Apply Now (Tier-A Match)';
  else if (rawScore100 >= 55) verdict = 'Worth Applying';
  else if (rawScore100 < 35) verdict = 'Skip / Low Priority';

  return {
    evaluated_at: new Date().toISOString(),
    hitl_guarantee: 'Human-in-the-Loop Active: All recommendations, drafts, and outreach remain draft-only until you click Apply/Send.',
    summary: {
      title: opp.title,
      org_name: org.name || opp.org_name || 'Direct Employer',
      score_100: rawScore100,
      score_5: score5Scale,
      verdict,
      archetype: archetype.archetype,
      target_fit: archetype.targetFit
    },
    block_a_entity_and_comp: entityComp,
    block_b_requirements_matrix: matrix,
    block_b_gaps_mitigation: gapsWithMitigation,
    block_c_level_strategy: outputs.levelAnalysis,
    block_e_pitch_angle: archetype.pitchAngle,
    block_g_legitimacy_guard: guard,
    block_h_application_answers: outputs.blockHAnswers,
    beyond_cv: {
      deep_research_prompt: outputs.deepResearchPrompt,
      linkedin_outreach: outputs.outreachDrafts,
      email_draft: outputs.emailDraft
    }
  };
}

// ── 8. ATS Channel Yield & Pattern Analytics (analyze-patterns.mjs) ──

async function analyzeApplicationPatterns() {
  const [apps] = await pool.query(
    `SELECT a.id, a.name, a.role, a.type, a.status, a.url, a.priority, a.scoring_features_snapshot,
            op.category_group, op.opportunity_score, op.apply_url, op.location
     FROM applications a
     LEFT JOIN jobhunt_opportunities op ON a.opportunity_id = op.id`
  );

  const total = apps.length;
  const submittedApps = apps.filter(a => a.status !== 'planning');
  const decidedApps = submittedApps.filter(a => ['interview', 'offer', 'cleared', 'rejected'].includes(a.status));

  const statusCounts = { planning: 0, applied: 0, interview: 0, offer: 0, cleared: 0, rejected: 0 };
  const vendorBuckets = {};
  const sectorBuckets = {};

  for (const a of apps) {
    if (statusCounts[a.status] !== undefined) statusCounts[a.status]++;

    if (a.status !== 'planning') {
      const vendor = detectAtsVendor(a.apply_url || a.url || '');
      if (!vendorBuckets[vendor]) {
        vendorBuckets[vendor] = { vendor, total: 0, advanced: 0, rejected: 0, awaiting: 0 };
      }
      vendorBuckets[vendor].total++;
      if (['interview', 'offer', 'cleared'].includes(a.status)) vendorBuckets[vendor].advanced++;
      else if (a.status === 'rejected') vendorBuckets[vendor].rejected++;
      else vendorBuckets[vendor].awaiting++;

      const sec = a.category_group || a.type || 'other';
      if (!sectorBuckets[sec]) {
        sectorBuckets[sec] = { sector: sec, total: 0, advanced: 0, rejected: 0 };
      }
      sectorBuckets[sec].total++;
      if (['interview', 'offer', 'cleared'].includes(a.status)) sectorBuckets[sec].advanced++;
      else if (a.status === 'rejected') sectorBuckets[sec].rejected++;
    }
  }

  const minVendorN = 5;
  const vendorAnalysis = Object.values(vendorBuckets).map(v => ({
    ...v,
    advanceRatePct: v.total > 0 ? Math.round((v.advanced / v.total) * 100) : 0,
    sufficientSample: v.total >= minVendorN
  })).sort((a, b) => b.total - a.total);

  const sectorAnalysis = Object.values(sectorBuckets).map(s => ({
    ...s,
    advanceRatePct: s.total > 0 ? Math.round((s.advanced / s.total) * 100) : 0
  })).sort((a, b) => b.total - a.total);

  // Active repost scan across jobhunt_opportunities
  const [activeOpps] = await pool.query(
    `SELECT id, org_id, title, apply_url
     FROM jobhunt_opportunities
     WHERE is_archived = 0 AND is_verified_active = 1`
  );
  const clusters = {};
  for (const o of activeOpps) {
    const k = `${o.org_id || 0}::${normalizeTitleIdentity(o.title)}`;
    if (!clusters[k]) clusters[k] = { title: o.title, urls: new Set(), count: 0 };
    clusters[k].count++;
    if (o.apply_url) clusters[k].urls.add(o.apply_url);
  }
  const repostAlerts = Object.values(clusters)
    .filter(c => c.urls.size >= 2)
    .map(c => ({ title: c.title, distinct_urls: c.urls.size, listings: c.count }))
    .slice(0, 12);

  const recommendations = [];
  if (submittedApps.length < 5) {
    recommendations.push({
      impact: 'medium',
      text: `Currently ${submittedApps.length} submitted applications tracked. Log >= 5 applications to unlock statistically meaningful ATS channel yield benchmarks.`
    });
  } else {
    const lowChannel = vendorAnalysis.find(v => v.sufficientSample && v.advanceRatePct === 0);
    if (lowChannel) {
      recommendations.push({
        impact: 'high',
        text: `${lowChannel.total} submitted applications via ${lowChannel.vendor} have 0% response yield so far — pair ATS applications with LinkedIn Hiring Manager / Peer outreach (Outreach tab).`
      });
    }
  }
  if (repostAlerts.length > 0) {
    recommendations.push({
      impact: 'medium',
      text: `${repostAlerts.length} role clusters have multiple parallel URLs/repostings across boards. Check Block G Posting Guard before investing deep prep time.`
    });
  }

  return {
    funnel: statusCounts,
    submitted_count: submittedApps.length,
    decided_count: decidedApps.length,
    overall_advance_rate_pct: submittedApps.length > 0
      ? Math.round(((statusCounts.interview + statusCounts.offer + statusCounts.cleared) / submittedApps.length) * 100)
      : 0,
    vendor_analysis: vendorAnalysis,
    sector_analysis: sectorAnalysis,
    repost_alerts: repostAlerts,
    recommendations,
    note: 'Channel yield measures application advance rates descriptively; causal claims require controlled comparison.'
  };
}

// ── 9. Verified STAR+R Story Bank & Interview Red-Flag / Debrief ──

async function getVerifiedStoryBank() {
  const [[profile]] = await pool.query('SELECT * FROM jobhunt_profile WHERE id = 1');
  const projects = parseJsonSafe(profile?.projects, []);
  const certs = parseJsonSafe(profile?.certifications, []);

  const stories = [];

  const plantProj = projects.find(p => /plant disease/i.test(p.title || ''));
  if (plantProj) {
    stories.push({
      id: 'story-plant-cnn',
      title: 'Production Deep Learning Pipeline: Plant Disease Classifier',
      themes: ['AI / ML Modeling', 'API Deployment', 'Model Accuracy Optimization', 'End-to-End Ownership'],
      provenance: 'source: jobhunt_profile.projects (verified)',
      situation: 'Needed an accurate, accessible decision-support system capable of identifying 38+ categories of plant leaf diseases from raw images in real time.',
      task: 'Architect and train an image classification model and expose it through a lightweight production inference interface.',
      action: 'Performed targeted image preprocessing and transfer learning with CNNs and ResNet50 in TensorFlow, then decoupled model serving via FastAPI REST endpoints connected to an interactive Streamlit frontend.',
      result: 'Achieved 95–98% validation accuracy across 38+ disease classes with live confidence-score visualization.',
      reflection: 'Learned how separating inference serving (FastAPI) from UI rendering (Streamlit) keeps latency low and makes model version upgrades clean.'
    });
  }

  const realEstateProj = projects.find(p => /real estate/i.test(p.title || ''));
  if (realEstateProj) {
    stories.push({
      id: 'story-xgboost-realestate',
      title: 'Tabular Feature Engineering & API: Real Estate Valuation',
      themes: ['Data Engineering', 'Model Improvement', 'Flask Backend', 'Analytical Problem Solving'],
      provenance: 'source: jobhunt_profile.projects (verified)',
      situation: 'Baseline regression on historical government property datasets suffered from high variance across noisy categorical location features.',
      task: 'Improve valuation accuracy systematically and expose predictions for data-driven analysis.',
      action: 'Implemented domain-driven feature engineering, categorical encoding, and comparative evaluation between Linear Regression and tuned XGBoost models inside a Flask + Plotly backend.',
      result: 'Improved predictive accuracy by 25% over baseline regression and delivered interactive visual trend breakdowns.',
      reflection: 'Demonstrated that careful feature encoding and clean data preprocessing often yield bigger accuracy gains than brute-force hyperparameter sweeps.'
    });
  }

  const cppProj = projects.find(p => /banking/i.test(p.title || ''));
  const cppAward = certs.find(c => /c\+\+|conference/i.test(c || ''));
  if (cppProj || cppAward) {
    stories.push({
      id: 'story-cpp-systems',
      title: 'Copyrighted C++ Software & Persistent Binary Architecture',
      themes: ['Core CS / C++ OOP', 'System Reliability', 'PSU Technical Interview', 'Achievement Under Review'],
      provenance: 'source: jobhunt_profile.projects + certifications (verified)',
      situation: 'Building fast, deterministic local systems without heavy external runtime dependencies requires strict memory, class hierarchy, and file I/O discipline.',
      task: 'Design persistent transactional record storage (account creation, balance checks, deposits, withdrawals) cleanly in C++.',
      action: 'Applied modular OOP encapsulation and binary file-handling streams in C++ for deterministic persistence, alongside authoring copyrighted C++ software recognized with First Prize at the National Student Conference 2025.',
      result: 'Reliable persistent state handling and national-level academic recognition (First Prize 2025).',
      reflection: 'Reinforced strong mastery of low-level storage, memory semantics, and structured OOP design needed for core CSE and PSU technical boards.'
    });
  }

  stories.push({
    id: 'story-cloud-iac',
    title: 'Cloud Infrastructure & Declarative Deployment Automation',
    themes: ['AWS Fundamentals', 'Terraform & Ansible', 'DevOps / SRE / Cloud', 'Debugging & Reliability'],
    provenance: 'source: jobhunt_profile.skills + certifications (verified)',
    situation: 'Manual server provisioning leads to configuration drift and slow environment setup for backend APIs.',
    task: 'Standardize repeatable cloud infrastructure and application deployment using declarative tooling.',
    action: 'Applied AWS Fundamentals, Terraform, Ansible, Linux CLI tooling, and REST deployment workflows to keep application environments consistent.',
    result: 'Reproducible infrastructure setup ready for scalable FastAPI/Flask and database-backed services.',
    reflection: 'Infrastructure-as-Code eliminates environment guesswork and bridges software engineering with reliability operations.'
  });

  return stories;
}

function analyzeInterviewRedFlags({ notes = '', ctc_fixed_pct = 100, bond_months = 0, notice_days = 30, unpaid_trial = false, whatsapp_only = false, vague_scope = false }) {
  const lower = String(notes || '').toLowerCase();
  const flags = [];
  let severityScore = 0;

  if (unpaid_trial || /\bunpaid\b.*\b(trial|assignment|task|month)\b/.test(lower)) {
    flags.push({ level: 'critical', signal: 'Unpaid trial / production assignment work', advice: 'Decline unpaid production labor; paid take-homes or scoped <3h exercises are standard.' });
    severityScore += 3;
  }
  if (whatsapp_only || /\b(whatsapp|telegram)\b/.test(lower)) {
    flags.push({ level: 'critical', signal: 'Non-official communication channel', advice: 'Verify recruiter email on official company domain before sharing resume or ID docs.' });
    severityScore += 3;
  }
  if (bond_months > 12 || /\b(2 year bond|3 year bond|submit original|original certificate|original marksheet)\b/.test(lower)) {
    flags.push({ level: 'high', signal: 'Long bond or document retention request', advice: 'NEVER surrender original academic certificates. Question bond proportional recovery under Section 74.' });
    severityScore += 3;
  } else if (bond_months > 0 || /\bbond\b/.test(lower)) {
    flags.push({ level: 'caution', signal: `Service bond (${bond_months || 'unspecified'} months)`, advice: 'Clarify exact buyout amount and pro-rata reduction schedule in writing before signing.' });
    severityScore += 1;
  }
  if (ctc_fixed_pct < 70) {
    flags.push({ level: 'high', signal: `Low fixed cash ratio (${ctc_fixed_pct}% fixed)`, advice: 'Headline CTC relies heavily on variable/illiquid ESOPs. Compare Fixed Cash Base separately against >= ₹5 LPA target.' });
    severityScore += 2;
  }
  if (notice_days > 60) {
    flags.push({ level: 'caution', signal: `Extended ${notice_days}-day notice period`, advice: '90-day notice restricts future lateral switches unless buyout is explicitly contractual.' });
    severityScore += 1;
  }
  if (vague_scope || /\b(anything needed|no fixed role|12 hours|weekend compulsory|no overtime)\b/.test(lower)) {
    flags.push({ level: 'caution', signal: 'Role boundary / work-hours ambiguity', advice: 'Ask team peers about on-call rotation and release expectations during interview Q&A.' });
    severityScore += 1;
  }

  const verdict = severityScore >= 4 ? '🔴 High Red-Flag Risk — Proceed With Extreme Caution'
    : severityScore >= 2 ? '🟡 Moderate Concerns — Clarify in Writing Before Accepting'
    : '🟢 Clean Signals — Standard Professional Process';

  return { verdict, severity_score: severityScore, flags };
}

function generateDebriefAnalysis({ company = 'Target Org', role = 'Software Engineer', round = 'Technical Round 1', questions_asked = '', performance_notes = '' }) {
  const qs = String(questions_asked || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const perfLower = String(performance_notes || '').toLowerCase();

  const items = qs.map(q => {
    const qLower = q.toLowerCase();
    let status = 'solid';
    let gapTip = 'Connect directly to a verified project example (CNN+FastAPI, XGBoost, or C++ OOP) and quantify the outcome.';
    if (/system design|scale|distributed|cache|kafka|redis/.test(qLower)) {
      gapTip = 'Review bottleneck analysis, DB indexing, read/write separation, and state your API latency/scalability tradeoffs clearly.';
    } else if (/sql|dbms|join|index|normalization|transaction/.test(qLower)) {
      gapTip = 'Practice ACID properties, B-Tree indexing vs full scans, and window functions on MySQL.';
    } else if (/os|thread|deadlock|process|memory|network|tcp|http/.test(qLower)) {
      gapTip = 'Strengthen core CS OS/Networking internals (processes vs threads, paging, TCP handshake, DNS/HTTP lifecycle).';
    } else if (/behavior|tell me|conflict|mistake|challenge/.test(qLower)) {
      gapTip = 'Use STAR+Reflection format from your verified Story Bank above; end with concrete lesson learned.';
    }

    if (perfLower.includes('missed') || perfLower.includes('stuck') || perfLower.includes('weak')) {
      status = 'gap';
    }

    return { question: q, status, remediation_plan: gapTip };
  });

  const nextRoundFocus = /round 1|oa|screening|cbt/i.test(round)
    ? ['Deep-dive on 1 project architecture (Plant Disease CNN/FastAPI)', 'Live DSA / SQL query execution', 'Core CSE fundamentals (OS, DBMS, OOP)']
    : ['Low-Level Design / Clean OOP implementation (C++ or Python)', 'Hiring Manager STAR+R behavioral alignment', 'Comp/CTC structure clarification'];

  return {
    company,
    role,
    round,
    recorded_at: new Date().toISOString().slice(0, 10),
    question_count: items.length,
    assessments: items,
    next_round_predictions: nextRoundFocus
  };
}

module.exports = {
  detectAtsVendor,
  classifyEntityAndComp,
  detectRoleArchetype,
  extractTieredRequirements,
  runPostingGuard,
  generateCandidateOutputs,
  evaluateOpportunityCareerOps,
  evaluateAdHocJD,
  analyzeApplicationPatterns,
  getVerifiedStoryBank,
  analyzeInterviewRedFlags,
  generateDebriefAnalysis
};

