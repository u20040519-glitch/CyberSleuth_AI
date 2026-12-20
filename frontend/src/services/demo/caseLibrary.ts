// =============================================================================
// CYBERSLEUTH AI - Centralised case library (10 Indian investigations)
// =============================================================================
// One source of truth for the documented case records. Every record keeps the
// same schema: case information, entities, evidence, timeline, forensic
// analysis, outcome and limitations.
//
// HONESTY RULES:
//  - Summaries stay at the level of widely documented public reporting and use
//    hedged language where sources disagree (alleged / reported / found).
//  - Evidence entries are SYNTHETIC TRAINING DATA built from the public case
//    record - never presented as the authentic original evidence. Each entry
//    is labelled `synthetic-training` and names what the real record contains.
//  - Reference URLs are included only where the resource is stable and
//    well-known; otherwise the reference names the institution and document.
//  - Post-cutoff developments may exist - every record says so in limitations.
// =============================================================================

type Module = 'deeptrace' | 'spytrace' | 'voiceproof' | 'cybersleuth'

import { TRAINING_FILES } from './trainingDataset.generated'

interface Finding {
  label: string
  detail: string
  method: 'measured' | 'heuristic' | 'model'
  severity: 'info' | 'warning' | 'danger'
}

export interface LibraryEvidence {
  key: string
  filename: string
  mime: string
  size: number
  module: Module
  description: string
  summary: string
  findings: Finding[]
}

export interface LibraryCase {
  index: number
  caseId: string
  name: string
  category: string
  priority: 'critical' | 'high' | 'medium' | 'low'
  appStatus: 'active' | 'review' | 'closed'
  investigationStatus: string
  location: string
  dateRange: string
  year: number
  summary: string
  background: string
  objectives: string[]
  references: { source: string; title: string; url?: string }[]
  entities: { persons: string[]; organizations: string[]; locations: string[]; digital: string[] }
  relationships: { from: string; to: string; relation: string }[]
  evidence: LibraryEvidence[]
  timeline: { timestamp: string; label: string; source: string; confidence: 'high' | 'medium' | 'low' }[]
  forensicTechniques: string[]
  limitations: string[]
  outcome: string
  lessons: string[]
}

export const CASE_LIBRARY: LibraryCase[] = [
  {
    index: 1,
    caseId: 'CASE-IN-001',
    name: 'Cosmos Bank Cyber Attack',
    category: 'cyber-financial',
    priority: 'critical',
    appStatus: 'active',
    investigationStatus: 'Trial reported underway on available public records',
    location: 'Pune, Maharashtra',
    dateRange: 'August 2018 (attack); investigation continued for years',
    year: 2018,
    summary:
      'Attackers compromised the server systems of Cosmos Co-operative Bank and executed fraudulent SWIFT transfers and coordinated ATM withdrawals, with reported losses of roughly Rs 94 crore. Public reporting describes malware on the ATM switch server and manipulation of interbank messaging.',
    background:
      'A cooperative bank operating ATM/switching infrastructure was targeted in a multi-channel fraud combining international card-network withdrawals with a SWIFT messaging compromise over a weekend.',
    objectives: [
      'Establish how the switch server and SWIFT environment were compromised',
      'Reconstruct the fraudulent transaction trail across ATM and SWIFT channels',
      'Preserve and verify logs for the financial audit trail',
    ],
    references: [
      { source: 'Press Trust of India / mainstream press', title: 'Cosmos Bank cyber fraud coverage (2018)' },
      { source: 'Pune City Police Cyber Crime Cell', title: 'Investigation reports as cited in press' },
      { source: 'Wikipedia', title: 'Cosmos Bank cyber attack', url: 'https://en.wikipedia.org/wiki/Cosmos_Bank_cyber_attack' },
    ],
    entities: {
      persons: ['Bank officials', 'Arrested suspects reported in press'],
      organizations: ['Cosmos Co-operative Bank', 'SWIFT network', 'VISA/Mastercard networks', 'Pune Cyber Police'],
      locations: ['Pune', 'Hong Kong (reported transfer destination)'],
      digital: ['ATM switch server', 'SWIFT messaging terminal', 'Malware on bank network'],
    },
    relationships: [
      { from: 'Malware', to: 'ATM switch server', relation: 'compromised' },
      { from: 'Fraudulent SWIFT messages', to: 'Hong Kong account', relation: 'transferred funds to (reported)' },
    ],
    evidence: [
      {
        key: 'cosmos-swift',
        filename: 'swift_message_log_excerpt.txt',
        mime: 'text/plain',
        size: 28_672,
        module: 'cybersleuth',
        description: 'Excerpt-style SWIFT message log with out-of-pattern transfers. SYNTHETIC - modelled on public reporting; not the bank\'s real log.',
        summary: 'Repeated high-value SWIFT transfers outside the normal daily pattern.',
        findings: [
          { label: 'Out-of-pattern transfer burst', detail: 'Multiple transfers in a short window to a single beneficiary - pattern described in public reporting.', method: 'heuristic', severity: 'warning' },
          { label: 'Weekend execution', detail: 'Transfers clustered on a weekend when review staffing is lower.', method: 'measured', severity: 'info' },
        ],
      },
      {
        key: 'cosmos-atm',
        filename: 'atm_withdrawal_geo_summary.csv',
        mime: 'text/csv',
        size: 14_336,
        module: 'cybersleuth',
        description: 'Aggregated ATM withdrawal summary by country. SYNTHETIC - counts illustrative, not real withdrawal records.',
        summary: 'Withdrawals spread across many countries within hours.',
        findings: [
          { label: 'Multi-country withdrawal window', detail: 'Withdrawals from several countries inside one day - the "cashing out" pattern reported publicly.', method: 'heuristic', severity: 'warning' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2018-08-11T00:00:00Z', label: 'Weekend attack window begins (reported)', source: 'Press reports', confidence: 'medium' },
      { timestamp: '2018-08-13T00:00:00Z', label: 'Fraudulent ATM withdrawals and SWIFT transfers detected', source: 'Press reports', confidence: 'medium' },
      { timestamp: '2018-08-14T00:00:00Z', label: 'Bank servers shut down; complaint filed with Pune cyber police', source: 'Press reports', confidence: 'medium' },
    ],
    forensicTechniques: ['Server log preservation and timeline reconstruction', 'Malware analysis of bank systems', 'Transaction pattern analysis', 'Financial forensics with card networks'],
    limitations: ['Loss figures are as reported and may have been revised', 'Post-2024 trial developments may not be reflected here', 'No original bank logs are public'],
    outcome: 'Arrests were reported and proceedings followed. Check current court records for the latest status.',
    lessons: ['Segregate SWIFT terminals from general network services', 'Continuous anomaly monitoring for interbank messages', 'Preserve logs before remediation'],
  },
  {
    index: 2,
    caseId: 'CASE-IN-002',
    name: 'Nithari Serial Killings',
    category: 'serial-homicide',
    priority: 'critical',
    appStatus: 'review',
    investigationStatus: 'Multiple trials and appeals over 15+ years',
    location: 'Nithari, Noida, Uttar Pradesh',
    dateRange: '2005-2006 disappearances; remains found December 2006',
    year: 2006,
    summary:
      'Children and young women went missing in Nithari village near Noida from 2005-2006. In December 2006, skeletal remains were recovered from a drain behind a house in Sector 31. Moninder Singh Pandher (house owner) and Surendra Koli (domestic help) were tried across multiple cases. Convictions and acquittals have alternated through trial courts, the Allahabad High Court and the Supreme Court.',
    background:
      'Repeated missing-person complaints were not linked to a common location until a recovered phone and a follow-up search led police to the drain behind the house.',
    objectives: [
      'Identify the recovered remains and link them to missing persons',
      'Establish how suspicious the initial police handling was',
      'Preserve forensic value of degraded skeletal and DNA evidence',
    ],
    references: [
      { source: 'Central Bureau of Investigation (CBI)', title: 'Investigation taken over in 2007' },
      { source: 'Allahabad High Court / Supreme Court', title: 'Appellate proceedings and orders' },
      { source: 'Wikipedia', title: 'Nithari killings', url: 'https://en.wikipedia.org/wiki/Nithari_killings' },
    ],
    entities: {
      persons: ['Moninder Singh Pandher (accused)', 'Surendra Koli (accused)', 'Missing children and women (victims)'],
      organizations: ['Noida Police', 'Uttar Pradesh Police', 'CBI', 'Forensic Science Laboratory'],
      locations: ['Sector 31, Noida', 'Nithari village'],
      digital: ['Recovered mobile phone', 'Case diaries'],
    },
    relationships: [
      { from: 'Surendra Koli', to: 'Moninder Singh Pandher', relation: 'domestic employee of' },
    ],
    evidence: [
      {
        key: 'nithari-dna',
        filename: 'skeletal_dna_matching_summary.txt',
        mime: 'text/plain',
        size: 12_288,
        module: 'cybersleuth',
        description: 'Summary layout of mitochondrial/nuclear DNA matching issues. SYNTHETIC - describes documented evidentiary difficulties; no real sequences.',
        summary: 'Degraded skeletal samples produced partial matches; several identifications relied on circumstantial evidence.',
        findings: [
          { label: 'Degraded DNA yield', detail: 'Bone samples stored in poor conditions commonly yield partial profiles - a documented forensic limitation.', method: 'heuristic', severity: 'warning' },
        ],
      },
      {
        key: 'nithari-scene',
        filename: 'drain_recovery_notes.txt',
        mime: 'text/plain',
        size: 8_192,
        module: 'cybersleuth',
        description: 'Recovery-notes excerpt. SYNTHETIC - based on public reporting of the December 2006 recovery.',
        summary: 'Initial recovery handled without standard scene discipline, per public reporting.',
        findings: [
          { label: 'Scene contamination risk', detail: 'Public reporting describes crowds and delayed formal logging at the recovery site.', method: 'heuristic', severity: 'danger' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2005-2006T00:00:00Z', label: 'Series of disappearances reported by families', source: 'Press reports', confidence: 'high' },
      { timestamp: '2006-12-29T00:00:00Z', label: 'Skeletal remains recovered from drain behind the house', source: 'Press reports', confidence: 'high' },
      { timestamp: '2007-01-11T00:00:00Z', label: 'CBI takes over the investigation', source: 'Press reports', confidence: 'high' },
    ],
    forensicTechniques: ['Skeletal examination', 'DNA profiling of degraded remains', 'Forensic anthropology', 'Calling/phone record linking'],
    limitations: ['Trial history is complex and changed repeatedly on appeal', 'Many details remain contested between prosecution and defence', 'This summary may not reflect the latest appellate status'],
    outcome: 'Mixed convictions and acquittals across cases; appellate outcomes varied. Consult the latest Supreme Court record.',
    lessons: ['Link missing-person reports across jurisdictions early', 'Secure the scene before media and crowds arrive', 'Preserve biological evidence for DNA in controlled conditions'],
  },
  {
    index: 3,
    caseId: 'CASE-IN-003',
    name: 'Aarushi Talwar-Hemraj Case',
    category: 'homicide',
    priority: 'high',
    appStatus: 'closed',
    investigationStatus: 'Parents acquitted on appeal (2017)',
    location: 'Jalvayu Vihar, Noida, Uttar Pradesh',
    dateRange: '16-17 May 2008 (offence); appeal decided October 2017',
    year: 2008,
    summary:
      'Thirteen-year-old Aarushi Talwar and domestic help Hemraj were found killed in their Noida home in May 2008. The CBI investigated with shifting theories over years. A trial court convicted the parents, Rajesh and Nupur Talwar, in 2013; the Allahabad High Court acquitted them in October 2017, holding the prosecution case unproven.',
    background:
      'The initial Noida police investigation focused on the father and the household staff; the case was transferred to the CBI and later split among CBI teams with different theories (insider "honour-killing" theory versus the possibility of outsiders).',
    objectives: [
      'Establish the actual sequence at the crime scene on the night',
      'Evaluate the reliability of the forensic reports',
      'Account for the mishandling of the terrace where Hemraj was found',
    ],
    references: [
      { source: 'Allahabad High Court', title: 'Appeal judgment acquitting Rajesh and Nupur Talwar (2017)' },
      { source: 'CBI', title: 'Successive investigation reports (2008-2012)' },
      { source: 'Wikipedia', title: 'Aarushi Talwar murder case', url: 'https://en.wikipedia.org/wiki/Aarushi_Talwar_murder_case' },
    ],
    entities: {
      persons: ['Aarushi Talwar (victim)', 'Hemraj Banjade (victim)', 'Rajesh Talwar (accused, later acquitted)', 'Nupur Talwar (accused, later acquitted)'],
      organizations: ['Noida Police', 'CBI', 'AIIMS Forensic Department', 'CBFL'],
      locations: ['Jalvayu Vihar, Noida', 'Terrace of the flat'],
      digital: ['Aarushi\'s mobile phone', 'Laptop and internet records', 'Call detail records'],
    },
    relationships: [
      { from: 'Rajesh Talwar', to: 'Aarushi Talwar', relation: 'father of' },
      { from: 'Hemraj', to: 'Talwar household', relation: 'domestic help at' },
    ],
    evidence: [
      {
        key: 'aarushi-cdr',
        filename: 'mobile_call_record_excerpt.csv',
        mime: 'text/csv',
        size: 16_384,
        module: 'cybersleuth',
        description: 'Call-record excerpt layout for the night of 16-17 May 2008. SYNTHETIC - field layout only; no real subscriber data.',
        summary: 'Multiple outgoing attempts from the victim\'s phone were central to the competing theories.',
        findings: [
          { label: 'Late-night activity', detail: 'Call attempts after midnight were a key element in CBI theories, per public reporting.', method: 'heuristic', severity: 'info' },
        ],
      },
      {
        key: 'aarushi-scene',
        filename: 'crime_scene_photo_reference.jpg',
        mime: 'image/jpeg',
        size: 142_336,
        module: 'deeptrace',
        description: 'Illustrative scene-photo placeholder. SYNTHETIC - not an actual photograph; real photos are not public.',
        summary: 'Illustrative only: shows the metadata problem that actual scene photos had (missing timestamps).',
        findings: [
          { label: 'EXIF absent (illustrative)', detail: 'Public reporting criticised the absence of disciplined scene documentation. This synthetic file only demonstrates the metadata check.', method: 'measured', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2008-05-16T00:00:00Z', label: 'Aarushi found dead at home; Hemraj reported missing', source: 'Court records', confidence: 'high' },
      { timestamp: '2008-05-17T00:00:00Z', label: 'Hemraj\'s body found on the terrace', source: 'Court records', confidence: 'high' },
      { timestamp: '2008-06-01T00:00:00Z', label: 'CBI takes over the case', source: 'Court records', confidence: 'high' },
      { timestamp: '2013-11-25T00:00:00Z', label: 'Trial court convicts both parents', source: 'Court records', confidence: 'high' },
      { timestamp: '2017-10-12T00:00:00Z', label: 'Allahabad High Court acquits both parents', source: 'Court records', confidence: 'high' },
    ],
    forensicTechniques: ['DNA profiling', 'Ballistics', 'Call detail record analysis', 'Scene reconstruction', 'Internet activity review'],
    limitations: ['The case remains officially unsolved after acquittal', 'Forensic reports were contested and some were criticised as inconsistent', 'Media saturation affected the process'],
    outcome: 'Rajesh and Nupur Talwar were acquitted by the Allahabad High Court in 2017; no one else has been convicted.',
    lessons: ['Preserve the scene immediately, including secondary locations like the terrace', 'Independent forensic oversight when initial handling is criticised', 'Separate evidence assessment from public narrative'],
  },
  {
    index: 4,
    caseId: 'CASE-IN-004',
    name: '26/11 Mumbai Terror Attacks Investigation',
    category: 'terrorism',
    priority: 'critical',
    appStatus: 'closed',
    investigationStatus: 'Kasab convicted and executed (2012); Pakistan-side trial separate',
    location: 'Mumbai, Maharashtra',
    dateRange: '26-29 November 2008',
    year: 2008,
    summary:
      'Ten attackers arrived by sea and struck multiple Mumbai locations (Chhatrapati Shivaji Terminus, Taj Mahal Palace and Oberoi hotels, Nariman House, Leopold Cafe and others) over three days, killing 166 people plus nine attackers. The lone captured attacker, Ajmal Kasab, was tried in a special Mumbai court; the NIA later handled the case. Digital evidence included VoIP calls, GPS on the captured boat Kuber, CCTV footage, and email communications.',
    background:
      'Maritime insertion via a hijacked fishing trawler (Kuber), coordinated command-and-control by phone and VoIP, and media coverage that was widely criticised for revealing operational details.',
    objectives: [
      'Establish the attackers\' origin, route and command structure',
      'Correlate VoIP, GPS, CCTV and call records',
      'Preserve evidence for the trial and international cooperation',
    ],
    references: [
      { source: 'National Investigation Agency (NIA)', title: 'Mumbai attack case files', url: 'https://www.nia.gov.in' },
      { source: 'Special Sessions Court, Mumbai', title: 'Judgment in the Kasab trial' },
      { source: 'Wikipedia', title: '2008 Mumbai attacks', url: 'https://en.wikipedia.org/wiki/2008_Mumbai_attacks' },
    ],
    entities: {
      persons: ['Ajmal Kasab (convicted attacker)', 'Handlers in Pakistan (as found by the court)', 'Victims and responders'],
      organizations: ['Lashkar-e-Taiba (as found in the trial)', 'Mumbai Police', 'NIA', 'FIA Pakistan'],
      locations: ['Mumbai', 'Karachi (launch point as documented)', 'Arabian Sea route'],
      digital: ['Kuber GPS unit', 'VoIP phones', 'CCTV systems', 'Email account used to claim responsibility'],
    },
    relationships: [
      { from: 'Kasab', to: 'Lashkar-e-Taiba', relation: 'member of (per trial court)' },
      { from: 'Handlers', to: 'Attackers', relation: 'directed via VoIP' },
    ],
    evidence: [
      {
        key: 'mumbai-voip',
        filename: 'voip_call_record_excerpt.csv',
        mime: 'text/csv',
        size: 18_432,
        module: 'cybersleuth',
        description: 'VoIP call-record excerpt layout. SYNTHETIC - structure modelled on the trial record; no real subscriber data.',
        summary: 'Multiple VoIP calls between handlers and attackers during the siege.',
        findings: [
          { label: 'Handler-attacker call chain', detail: 'Repeated calls to the same numbers during the attack - the pattern described in the trial judgment.', method: 'heuristic', severity: 'warning' },
        ],
      },
      {
        key: 'mumbai-cctv',
        filename: 'cst_cctv_frame_reference.jpg',
        mime: 'image/jpeg',
        size: 98_304,
        module: 'deeptrace',
        description: 'Illustrative CCTV frame placeholder. SYNTHETIC - the real CST footage is part of the court record, not reproduced here.',
        summary: 'Illustrates the low-resolution CCTV problem: compressed frames limit identification.',
        findings: [
          { label: 'Low resolution / motion blur', detail: 'Heuristic observation about compressed CCTV frames - identification relied on corroboration.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2008-11-26T00:00:00Z', label: 'Attackers land in Mumbai; CST firing begins around 21:30', source: 'Trial record', confidence: 'high' },
      { timestamp: '2008-11-27T00:00:00Z', label: 'Kasab captured at Girgaon Chowpatty following the Skoda encounter', source: 'Trial record', confidence: 'high' },
      { timestamp: '2008-11-29T00:00:00Z', label: 'Nariman House and Taj operations conclude', source: 'Trial record', confidence: 'high' },
      { timestamp: '2012-11-21T00:00:00Z', label: 'Kasab executed at Yerwada jail', source: 'Official statement', confidence: 'high' },
    ],
    forensicTechniques: ['VoIP and call record correlation', 'GPS track reconstruction', 'CCTV review', 'Ballistics', 'Explosive residue analysis', 'Email attribution'],
    limitations: ['Pakistan-side proceedings have a separate, unresolved history', 'Some evidence remains contested between governments', 'This record relies on the Indian trial record'],
    outcome: 'Kasab was convicted and executed in 2012. The Pakistani trial of co-accused in Islamabad has been reported as unresolved for years.',
    lessons: ['Live-broadcast discipline during attacks', 'GPS and VoIP evidence are time-critical', 'International legal cooperation is slow but essential'],
  },
  {
    index: 5,
    caseId: 'CASE-IN-005',
    name: 'Sheena Bora Murder Investigation',
    category: 'homicide',
    priority: 'high',
    appStatus: 'review',
    investigationStatus: 'Trial proceedings; check latest court status',
    location: 'Mumbai / Raigad, Maharashtra',
    dateRange: 'April 2012 (offence alleged); arrests August 2015',
    year: 2012,
    summary:
      'Sheena Bora disappeared in April 2012 and was long missing. In 2015, the case was reopened after an alleged link emerged during a separate investigation; remains from a forest in Raigad were DNA-matched and arrests followed, including Indrani Mukerjea (her mother), Sanjeev Khanna and driver Shyamvar Rai. The motive alleged by prosecutors involved financial/relationship disputes. The case passed to the CBI in 2015.',
    background:
      'The disappearance was initially treated as an adult going away. A chance lead in a 2015 case re-opened it, leading to exhumation and DNA identification of the burned remains.',
    objectives: [
      'Identify the deceased from burned remains via DNA',
      'Establish who transported the body and when',
      'Correlate phone locations and communications with the alleged timeline',
    ],
    references: [
      { source: 'CBI', title: 'Investigation transferred from Mumbai Police in 2015' },
      { source: 'Bombay High Court', title: 'Bail proceedings and trial supervision' },
      { source: 'Wikipedia', title: 'Murder of Sheena Bora', url: 'https://en.wikipedia.org/wiki/Murder_of_Sheena_Bora' },
    ],
    entities: {
      persons: ['Sheena Bora (victim)', 'Indrani Mukerjea (accused)', 'Shyamvar Rai (driver, accused)', 'Sanjeev Khanna (accused)', 'Peter Mukerjea (accused then discharged by CBI, per reports)'],
      organizations: ['Mumbai Police', 'Khar Police', 'CBI', 'Forensic Science Laboratory'],
      locations: ['Mumbai', 'Pen/Raigad forest'],
      digital: ['Cell tower records', 'Call records between accused', 'Email communications'],
    },
    relationships: [
      { from: 'Sheena Bora', to: 'Indrani Mukerjea', relation: 'daughter of' },
      { from: 'Shyamvar Rai', to: 'Indrani Mukerjea', relation: 'driver for' },
    ],
    evidence: [
      {
        key: 'sheena-cdr',
        filename: 'mumbai_cell_tower_record_excerpt.csv',
        mime: 'text/csv',
        size: 15_360,
        module: 'cybersleuth',
        description: 'Cell-tower record excerpt layout for the alleged April 2012 window. SYNTHETIC - no real subscriber data.',
        summary: 'Co-location of accused phones on the alleged route was central to the prosecution.',
        findings: [
          { label: 'Co-located handsets', detail: 'Multiple accused handsets hitting the same towers on one route - the pattern argued at trial.', method: 'heuristic', severity: 'warning' },
        ],
      },
      {
        key: 'sheena-dna',
        filename: 'dna_identification_note.txt',
        mime: 'text/plain',
        size: 6_144,
        module: 'cybersleuth',
        description: 'DNA identification note. SYNTHETIC - describes the public record that remains were matched to Sheena Bora.',
        summary: 'Remains were identified through DNA comparison per public reports.',
        findings: [
          { label: 'Degraded remains', detail: 'Burned remains required DNA methods - documented challenge in this case.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2012-04-24T00:00:00Z', label: 'Sheena Bora last seen (reported)', source: 'Court reports', confidence: 'high' },
      { timestamp: '2015-08-24T00:00:00Z', label: 'Driver arrested in a separate case; Bora link alleged', source: 'Press reports', confidence: 'medium' },
      { timestamp: '2015-08-25T00:00:00Z', label: 'Indrani Mukerjea arrested', source: 'Press reports', confidence: 'high' },
      { timestamp: '2015-09-01T00:00:00Z', label: 'CBI takes over', source: 'Press reports', confidence: 'high' },
    ],
    forensicTechniques: ['DNA identification of burned remains', 'Cell-tower call record analysis', 'Forensic anthropology', 'Digital correspondence review'],
    limitations: ['Trial outcome may have changed after my knowledge cutoff - check current status', 'Much of the narrative in the press is allegation, not finding', 'Exact sequence of the 2012 events remains contested in court'],
    outcome: 'Trial proceedings extended for years; accused were released on bail at various points. Consult the latest Bombay Special Court record.',
    lessons: ['Treat missing-adult reports with follow-up, not closure', 'Early forensic retrieval of remains is decisive', 'Phone location evidence needs skilled interpretation'],
  },
  {
    index: 6,
    caseId: 'CASE-IN-006',
    name: 'Narada Sting Operation Case',
    category: 'corruption',
    priority: 'high',
    appStatus: 'active',
    investigationStatus: 'ED and CBI proceedings; jurisdictional disputes',
    location: 'Kolkata / West Bengal',
    dateRange: 'Sting videos released March 2016; FIRs from 2017',
    year: 2016,
    summary:
      'Sting videos released in 2016 purported to show politicians and business figures handling cash. The Enforcement Directorate (money laundering) and CBI opened cases. Proceedings were complicated by a West Bengal government withdrawal of consent for the CBI probe and by High Court/Supreme Court litigation over who may investigate.',
    background:
      'Narada News recorded the footage; the authenticity and context became central issues, with those shown disputing the interpretation.',
    objectives: [
      'Authenticate the recordings',
      'Trace the funds shown, if real',
      'Establish jurisdiction between ED and CBI',
    ],
    references: [
      { source: 'Enforcement Directorate', title: 'PMLA cases arising from the footage' },
      { source: 'Calcutta High Court / Supreme Court', title: 'Proceedings on consent and transfer' },
      { source: 'Wikipedia', title: 'Narada sting operation', url: 'https://en.wikipedia.org/wiki/Narada_sting_operation' },
    ],
    entities: {
      persons: ['Political figures shown in the footage (allegation, not finding)', 'Narada News personnel'],
      organizations: ['Narada News', 'Enforcement Directorate', 'CBI', 'West Bengal government'],
      locations: ['Kolkata'],
      digital: ['Sting video files', 'Pen drives', 'Seized devices'],
    },
    relationships: [
      { from: 'Narada News', to: 'Sting footage', relation: 'published' },
      { from: 'ED', to: 'PMLA proceedings', relation: 'investigated via' },
    ],
    evidence: [
      {
        key: 'narada-video',
        filename: 'sting_video_excerpt.mp4',
        mime: 'video/mp4',
        size: 4_194_304,
        module: 'deeptrace',
        description: 'Illustrative video excerpt placeholder. SYNTHETIC - the actual footage is contested and not reproduced.',
        summary: 'Video authenticity questions: edit points and metadata were central.',
        findings: [
          { label: 'Metadata stripped', detail: 'Published clips commonly lose original metadata - a general authenticity problem, not specific to this case.', method: 'heuristic', severity: 'warning' },
        ],
      },
      {
        key: 'narada-audio',
        filename: 'sting_audio_track_excerpt.wav',
        mime: 'audio/wav',
        size: 2_097_152,
        module: 'voiceproof',
        description: 'Audio track excerpt. SYNTHETIC - no real recording; demonstrates splice checks relevant to sting footage.',
        summary: 'Audio continuity check: cut points would show discontinuities.',
        findings: [
          { label: 'Splice-check demonstration', detail: 'Phase discontinuity detection is the technique used for edited sting audio - heuristic only.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2016-03-14T00:00:00Z', label: 'Sting footage released publicly', source: 'Media', confidence: 'high' },
      { timestamp: '2017-04-17T00:00:00Z', label: 'CBI FIRs recorded', source: 'Press reports', confidence: 'high' },
      { timestamp: '2017-07-00T00:00:00Z', label: 'West Bengal withdraws general consent to CBI', source: 'Press reports', confidence: 'high' },
    ],
    forensicTechniques: ['Video authentication', 'Audio splice detection', 'Financial trail analysis (ED)', 'Device seizure'],
    limitations: ['Authenticity of the footage was itself disputed', 'Political context means public claims must be separated from proceedings', 'Outcome status changes frequently - check ED/CBI/Supreme Court records'],
    outcome: 'Several politicians were questioned or arrested at various stages; no final judicial finding is asserted here.',
    lessons: ['Handle sting media with chain custody from day one', 'Original files, not distributed copies, are needed for authentication', 'Jurisdictional consent matters even in strong cases'],
  },
  {
    index: 7,
    caseId: 'CASE-IN-007',
    name: 'Nirav Modi-PNB Fraud Case',
    category: 'financial-fraud',
    priority: 'critical',
    appStatus: 'active',
    investigationStatus: 'CBI/ED investigations; extradition litigation in the UK',
    location: 'Mumbai, Maharashtra (bank); international',
    dateRange: 'LoUs from 2011; disclosed February 2018',
    year: 2018,
    summary:
      'Punjab National Bank disclosed in February 2018 that fraudulent Letters of Undertaking worth roughly USD 1.8-2 billion had been issued to firms connected to jewellers Nirav Modi and Mehul Choksi. The CBI and ED investigated bank officials and the businesses. Modi was arrested in London in 2019; a UK court ordered extradition in 2021, affirmed on appeal in 2022; final extradition has been contested.',
    background:
      'LoUs issued through a PNB Mumbai branch were used to obtain buyer credit from overseas bank branches without matching collateral or proper entry into the bank\'s core system, per the complaints.',
    objectives: [
      'Establish how LoUs were issued without collateral',
      'Trace funds through overseas branches',
      'Preserve SWIFT messages and internal correspondence',
    ],
    references: [
      { source: 'Central Bureau of Investigation (CBI)', title: 'FIR against bank officials and firms (2018)', url: 'https://cbi.gov.in' },
      { source: 'Enforcement Directorate', title: 'PMLA attachments' },
      { source: 'Wikipedia', title: 'Punjab National Bank fraud (2018)', url: 'https://en.wikipedia.org/wiki/Punjab_National_Bank_scam' },
    ],
    entities: {
      persons: ['Nirav Modi (accused)', 'Mehul Choksi (accused)', 'Bank officials (some arrested)'],
      organizations: ['Punjab National Bank', 'Firestar Group', 'Gitanjali Group', 'CBI', 'ED', 'UK courts'],
      locations: ['Mumbai', 'Hong Kong', 'London', 'Antigua'],
      digital: ['SWIFT messages', 'Core-banking entries', 'LoU documents', 'Emails'],
    },
    relationships: [
      { from: 'Nirav Modi', to: 'Firestar Group', relation: 'founder' },
      { from: 'PNB branch', to: 'Overseas bank branches', relation: 'issued LoUs to' },
    ],
    evidence: [
      {
        key: 'pnb-swift',
        filename: 'lous_swift_message_excerpt.csv',
        mime: 'text/csv',
        size: 22_016,
        module: 'cybersleuth',
        description: 'SWIFT message excerpt layout. SYNTHETIC - structure modelled on the complaint; no real messages.',
        summary: 'Repeated LoU issuance without corresponding core-bank entries.',
        findings: [
          { label: 'SWIFT vs core-bank mismatch', detail: 'Messages exist on the SWIFT side without matching core-banking collateral entries - the gap described in the complaints.', method: 'heuristic', severity: 'danger' },
        ],
      },
      {
        key: 'pnb-doc',
        filename: 'lending_correspondence_excerpt.txt',
        mime: 'text/plain',
        size: 9_216,
        module: 'cybersleuth',
        description: 'Correspondence excerpt. SYNTHETIC - summarises the publicly reported control failures.',
        summary: 'Internal approvals bypassed standard collateral checks, per the complaints.',
        findings: [
          { label: 'Approval bypass', detail: 'Documents describe LoUs renewed without collateral - allegation in the charge sheet.', method: 'heuristic', severity: 'warning' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2018-01-16T00:00:00Z', label: 'PNB begins internal review after overseas branch queries', source: 'Complaint', confidence: 'high' },
      { timestamp: '2018-02-14T00:00:00Z', label: 'PNB files complaint with CBI', source: 'Press reports', confidence: 'high' },
      { timestamp: '2019-03-19T00:00:00Z', label: 'Nirav Modi arrested in London', source: 'Press reports', confidence: 'high' },
      { timestamp: '2021-02-25T00:00:00Z', label: 'UK court orders extradition', source: 'UK court record', confidence: 'high' },
    ],
    forensicTechniques: ['SWIFT message analysis', 'Financial auditing', 'Asset tracing (ED)', 'Document examination'],
    limitations: ['Extradition status changes - check latest UK/India records', 'Amounts quoted vary by source (USD 1.8-2bn)', 'Guilt or innocence is for the courts'],
    outcome: 'Extradition litigation continued; Nirav Modi has been in London custody/on bail per UK proceedings. Mehul Choksi\'s case in Antigua/Dominica is separate.',
    lessons: ['SWIFT traffic must reconcile with core banking daily', 'Dual controls on LoU issuance', 'Branch-level exceptions need central oversight'],
  },
  {
    index: 8,
    caseId: 'CASE-IN-008',
    name: 'Kerala Gold Smuggling Case',
    category: 'smuggling',
    priority: 'high',
    appStatus: 'review',
    investigationStatus: 'NIA/ED/Customs cases; trial proceedings',
    location: 'Thiruvananthapuram, Kerala',
    dateRange: 'Seizure July 2020',
    year: 2020,
    summary:
      'Customs intercepted diplomatic baggage at Trivandrum airport carrying gold worth about Rs 15 crore in July 2020. The baggage had been routed through the UAE consulate channel. The NIA took over, along with ED and Customs proceedings. Prominent accused included consulate-linked staff and a former senior Kerala official M. Sivasankar. The case became politically charged, with allegations disputed across parties.',
    background:
      'Diplomatic cargo is exempt from normal inspection under the Vienna Convention, making the channel a documented smuggling vector. Some accused later became approvers or made public statements that courts evaluated separately.',
    objectives: [
      'Establish who arranged the diplomatic channel abuse',
      'Trace gold receipts and financial beneficiaries',
      'Separate political allegation from provable conduct',
    ],
    references: [
      { source: 'National Investigation Agency', title: 'NIA case on smuggling through the UAE consulate channel' },
      { source: 'Enforcement Directorate', title: 'PMLA proceedings' },
      { source: 'Wikipedia', title: 'Kerala gold smuggling case', url: 'https://en.wikipedia.org/wiki/Kerala_gold_smuggling_case' },
    ],
    entities: {
      persons: ['Swapna Suresh (accused)', 'Sarith P S (accused)', 'M. Sivasankar (accused official)', 'Sandeep Nair (accused)'],
      organizations: ['UAE Consulate, Trivandrum', 'NIA', 'ED', 'Kerala Customs', 'Kerala government'],
      locations: ['Trivandrum airport', 'Kochi', 'UAE'],
      digital: ['Chat messages', 'Financial records', 'Consulate cargo documents'],
    },
    relationships: [
      { from: 'Swapna Suresh', to: 'UAE Consulate', relation: 'employee per reports' },
      { from: 'M. Sivasankar', to: 'Kerala government', relation: 'former principal secretary' },
    ],
    evidence: [
      {
        key: 'kerala-cargo',
        filename: 'diplomatic_cargo_manifest_excerpt.txt',
        mime: 'text/plain',
        size: 7_680,
        module: 'cybersleuth',
        description: 'Cargo manifest excerpt layout. SYNTHETIC - modelled on the public reporting; not the real manifest.',
        summary: 'Diplomatic baggage channel used for non-diplomatic contents.',
        findings: [
          { label: 'Channel abuse pattern', detail: 'Non-diplomatic goods routed as diplomatic baggage - established publicly when the seizure occurred.', method: 'measured', severity: 'warning' },
        ],
      },
      {
        key: 'kerala-chat',
        filename: 'messaging_log_excerpt.txt',
        mime: 'text/plain',
        size: 5_120,
        module: 'cybersleuth',
        description: 'Messaging excerpt layout. SYNTHETIC - no real chat content; the real chats are part of the case record.',
        summary: 'Chat records among accused were central; content is disputed between sides.',
        findings: [
          { label: 'Content disputed', detail: 'Accused have made conflicting public statements - courts must weigh authenticity.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2020-07-05T00:00:00Z', label: 'Gold seized at Trivandrum airport', source: 'Official statements', confidence: 'high' },
      { timestamp: '2020-07-07T00:00:00Z', label: 'NIA takes over the case', source: 'Press reports', confidence: 'high' },
      { timestamp: '2020-10-28T00:00:00Z', label: 'M. Sivasankar suspended by the state government', source: 'Press reports', confidence: 'high' },
    ],
    forensicTechniques: ['Customs inspection records', 'Financial tracing', 'Digital chat forensics', 'Statement evaluation'],
    limitations: ['Politically contested - allegations abound', 'Trial status changes - check NIA/ED records', 'Approver statements require judicial weighing'],
    outcome: 'Multiple accused were arrested and released on bail at different stages; trials continued. No final guilt finding is asserted here.',
    lessons: ['Diplomatic pouches need oversight mechanisms that respect the Vienna Convention', 'Keep records of who authorises cargo routing', 'Separate political narrative from case record'],
  },
  {
    index: 9,
    caseId: 'CASE-IN-009',
    name: 'Vyapam Recruitment Scam',
    category: 'corruption',
    priority: 'high',
    appStatus: 'review',
    investigationStatus: 'CBI investigation from 2015; many convictions',
    location: 'Madhya Pradesh',
    dateRange: '2008-2013 (scam period); CBI takeover July 2015',
    year: 2013,
    summary:
      'The Madhya Pradesh Professional Examination Board (Vyapam) administered entrance and recruitment tests that were allegedly manipulated through impersonation, answer-sheet substitution and collusion with officials. The Special Task Force from 2013 and later the CBI investigated. Numerous people linked to the case - accused, witnesses and family members - died in various circumstances, which triggered Supreme Court petitions and major controversy over the figures and causes.',
    background:
      'Computerised OMR answer sheets and identity checks were exploited. Cases covered medical entrance (PMT), state services, police recruitment and others.',
    objectives: [
      'Establish the extent of impersonation in given exams',
      'Preserve seized digital records from the board',
      'Determine the circumstances of associated deaths',
    ],
    references: [
      { source: 'Central Bureau of Investigation', title: 'Vyapam investigations (from 2015)' },
      { source: 'Supreme Court of India', title: 'Petitions on investigation and deaths (transferred in 2015)' },
      { source: 'Wikipedia', title: 'Vyapam scam', url: 'https://en.wikipedia.org/wiki/Vyapam_scam' },
    ],
    entities: {
      persons: ['Exam aspirants and impersonators', 'Board officials (some convicted)', 'Investigators from STF and CBI'],
      organizations: ['MP Professional Examination Board', 'MP Special Task Force', 'CBI', 'Supreme Court'],
      locations: ['Bhopal', 'Indore', 'Gwalior (exam centres)'],
      digital: ['OMR sheets', 'Seized computers and hard disks', 'Candidate biometrics'],
    },
    relationships: [
      { from: 'Impersonators', to: 'Exam candidates', relation: 'appeared for' },
      { from: 'Board insiders', to: 'Answer sheets', relation: 'manipulated per FIRs' },
    ],
    evidence: [
      {
        key: 'vyapam-omr',
        filename: 'omr_sheet_anomaly_summary.csv',
        mime: 'text/csv',
        size: 11_264,
        module: 'cybersleuth',
        description: 'OMR anomaly summary. SYNTHETIC - demonstrates the comparison method; no real candidate data.',
        summary: 'Biometric vs. handwriting mismatch clusters at particular centres.',
        findings: [
          { label: 'Cluster of mismatches', detail: 'Impersonation cases clustered at specific centres - the pattern in the investigation record.', method: 'heuristic', severity: 'warning' },
        ],
      },
      {
        key: 'vyapam-disk',
        filename: 'seized_media_inventory.txt',
        mime: 'text/plain',
        size: 4_608,
        module: 'cybersleuth',
        description: 'Seized-media inventory layout. SYNTHETIC - models the documented disk seizures.',
        summary: 'Hundreds of digital items seized; chain of custody mattered given the volume.',
        findings: [
          { label: 'Volume challenge', detail: 'Large seized-media volume makes chain-of-custody tracking decisive.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '2013-07-00T00:00:00Z', label: 'MP STF begins investigating the exam manipulation', source: 'Press reports', confidence: 'high' },
      { timestamp: '2015-07-09T00:00:00Z', label: 'Supreme Court transfers investigation to CBI', source: 'Court order reports', confidence: 'high' },
      { timestamp: '2015-07-00T00:00:00Z', label: 'Series of deaths of persons linked to the case widely reported', source: 'Media', confidence: 'medium' },
    ],
    forensicTechniques: ['OMR sheet analysis', 'Handwriting and biometric comparison', 'Hard-disk imaging', 'Financial link analysis'],
    limitations: ['Death counts and causes were disputed between authorities and media', 'Conviction statistics vary by source', 'Political accusations are not findings'],
    outcome: 'Many accused were convicted in trial courts over the years; appeals continued. The case was a major test of high-profile investigation independence.',
    lessons: ['Biometric capture at every exam stage', 'Independent oversight of recruitment boards', 'Transparent statistics when deaths are alleged to be connected'],
  },
  {
    index: 10,
    caseId: 'CASE-IN-010',
    name: 'Rajiv Gandhi Assassination Investigation',
    category: 'terrorism',
    priority: 'critical',
    appStatus: 'closed',
    investigationStatus: 'Convictions with eventual releases (2014-2022)',
    location: 'Sriperumbudur, Tamil Nadu',
    dateRange: '21 May 1991; decades of proceedings',
    year: 1991,
    summary:
      'Former Prime Minister Rajiv Gandhi was killed by an LTTE suicide bomber at an election rally in Sriperumbudur on 21 May 1991. The CBI\'s Special Investigation Team (SIT) prosecuted the case under TADA. Seven persons received death sentences, later commuted; S. Nalini remains in prison while others were released by 2022 (A.G. Perarivalan in May 2022, six more in November 2022 by the Supreme Court). The investigation implicated the LTTE, a documented finding extensively examined by committees including the Jain Commission.',
    background:
      'The SIT relied on forensic examination of the blast, witness statements, recovered items and the testimony of approvers. The convicted included persons who said they did not know the target in advance, a point that drove the release cases.',
    objectives: [
      'Reconstruct the conspiracy network',
      'Forensically analyse the blast',
      'Establish roles of each accused',
    ],
    references: [
      { source: 'CBI Special Investigation Team', title: 'Charge sheet and multi-volumes of evidence' },
      { source: 'Supreme Court of India', title: 'Orders on commutation and release (2014-2022)' },
      { source: 'Jain Commission Report', title: 'Report on the assassination circumstances' },
      { source: 'Wikipedia', title: 'Assassination of Rajiv Gandhi', url: 'https://en.wikipedia.org/wiki/Assassination_of_Rajiv_Gandhi' },
    ],
    entities: {
      persons: ['Rajiv Gandhi (victim)', 'S. Nalini (convicted, in prison)', 'A.G. Perarivalan (released 2022)', 'V. Sriharan and others (released 2022)'],
      organizations: ['LTTE (found responsible in the Indian proceedings)', 'CBI SIT', 'TADA court', 'Congress party'],
      locations: ['Sriperumbudur', 'Chennai', 'Jaffna (implicated area)'],
      digital: ['Wireless and bank records of the period', 'Recovered camera and materials'],
    },
    relationships: [
      { from: 'S. Nalini', to: 'LTTE', relation: 'associated per court findings' },
      { from: 'SIT', to: 'LTTE network', relation: 'investigated' },
    ],
    evidence: [
      {
        key: 'rg-blast',
        filename: 'blast_scene_forensic_note.txt',
        mime: 'text/plain',
        size: 9_728,
        module: 'cybersleuth',
        description: 'Blast forensics note. SYNTHETIC - summarises the public record of the forensic examination.',
        summary: 'Explosive residue analysis identified RDX-based device components, per the trial record.',
        findings: [
          { label: 'Explosive residue', detail: 'RDX components were part of the prosecution\'s forensic case - a documented finding of the trial record.', method: 'measured', severity: 'danger' },
        ],
      },
      {
        key: 'rg-photo',
        filename: 'rally_crowd_photo_reference.jpg',
        mime: 'image/jpeg',
        size: 118_784,
        module: 'deeptrace',
        description: 'Illustrative crowd-photo placeholder. SYNTHETIC - no actual photograph of the event.',
        summary: 'Illustrates identification-from-crowd-photos difficulty in 1991 (no digital capture).',
        findings: [
          { label: 'Pre-digital evidence era', detail: 'Film-based photos had no metadata; identification relied on testimony and physical items.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
    timeline: [
      { timestamp: '1991-05-21T00:00:00Z', label: 'Bomb attack at Sriperumbudur rally (~22:20 IST)', source: 'Official record', confidence: 'high' },
      { timestamp: '1998-01-28T00:00:00Z', label: 'TADA court convicts 26 persons', source: 'Court record', confidence: 'high' },
      { timestamp: '2014-02-18T00:00:00Z', label: 'Supreme Court commutes death sentences to life', source: 'Court record', confidence: 'high' },
      { timestamp: '2022-05-18T00:00:00Z', label: 'Supreme Court releases A.G. Perarivalan', source: 'Court record', confidence: 'high' },
      { timestamp: '2022-11-11T00:00:00Z', label: 'Supreme Court orders release of remaining six', source: 'Court record', confidence: 'high' },
    ],
    forensicTechniques: ['Explosive residue analysis', 'Ballistics', 'Photographic comparison (analogue era)', 'Network reconstruction from testimony'],
    limitations: ['Political sensitivities surround the case', 'The Jain Commission findings were wider than the criminal case', 'Details of individual roles were contested through decades'],
    outcome: 'Convictions resulted; all except S. Nalini were released by 2022. The judicial findings did not reach the LTTE\'s leadership directly due to their separate location.',
    lessons: ['Early preservation of physical scene evidence is decisive', 'Long-running prosecutions strain the meaning of a fair trial timeline', 'Separate political commissions from criminal findings'],
  },
]

// ---------------------------------------------------------------------------
// Snapshot integration
// ---------------------------------------------------------------------------

const OWNER_ID = 'd7902ec8-1b69-456d-bfaa-804ab1b2ab3d'
const OWNER_NAME = 'Lead Investigator'

/** Deterministic synthetic demo digest (64 hex chars). Not a real file hash. */
function hex64(tag: string): string {
  let seed = 0
  for (const ch of tag) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
  let out = ''
  for (let i = 0; i < 64; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0
    out += (seed % 16).toString(16)
  }
  return out
}

const n8 = (n: number) => `f0${String(n).padStart(6, '0')}` // 8 hex chars
const invId = (n: number) => `${n8(n)}-0000-4000-8000-000000000000`
const evId = (n: number, i: number) => `${n8(n)}-00${i}0-4000-8000-00000000000${i}`
const anId = (n: number, i: number) => `${n8(n)}-00${i}0-4a00-8000-00000000000${i}`
const rpId = (n: number) => `${n8(n)}-0000-4b00-8000-000000000000`

export function extendWithCaseLibrary(snapshot: any): void {
  if (!snapshot || snapshot.__caseLibraryExtended) return
  snapshot.__caseLibraryExtended = true

  for (const c of CASE_LIBRARY) {
    const createdAt = c.timeline[0]?.timestamp || `${c.year}-01-01T00:00:00Z`
    const evidenceItems = c.evidence.map((e, i) => ({
      id: evId(c.index, i),
      investigation_id: invId(c.index),
      original_filename: e.filename,
      file_size: e.size,
      mime_type: e.mime,
      sha256_hash: hex64(e.key),
      storage_path: `evidence-originals/${invId(c.index)}/library-${e.key}`,
      status: 'analyzed',
      uploaded_by: OWNER_ID,
      uploaded_at: createdAt,
      processed_at: createdAt,
      thumbnail_path: null,
      metadata: {
        demo: true,
        classification: 'SYNTHETIC-TRAINING',
        library_case: c.caseId,
        description: e.description,
      },
      uploaded_by_name: OWNER_NAME,
    }))

    const trainingItems = TRAINING_FILES.filter((t) => t.caseIndex === c.index).map((t) => ({
      id: t.evidenceId,
      investigation_id: invId(c.index),
      original_filename: t.filename,
      file_size: t.size,
      mime_type: t.mime,
      sha256_hash: t.sha256,
      storage_path: t.path,
      status: 'collected',
      uploaded_by: OWNER_ID,
      uploaded_at: createdAt,
      processed_at: null,
      thumbnail_path: null,
      metadata: {
        demo: true,
        classification: t.classification,
        source: t.source,
        compatible_tools: t.compatibleTools,
        expected_output: t.expectedOutput,
      },
      uploaded_by_name: OWNER_NAME,
    }))
    const allItems = [...evidenceItems, ...trainingItems]

    snapshot.files = snapshot.files || {}
    for (const t of trainingItems) snapshot.files[t.id] = t.storage_path

    snapshot.investigations[invId(c.index)] = {
      id: invId(c.index),
      case_id: c.caseId,
      title: c.name,
      description: c.summary,
      category: c.category,
      priority: c.priority,
      status: c.appStatus,
      owner_id: OWNER_ID,
      notes: c.investigationStatus,
      created_at: createdAt,
      updated_at: createdAt,
      evidence_count: allItems.length,
      analysis_count: c.evidence.length,
      owner_name: OWNER_NAME,
      assigned_users: ['investigator@cybersleuth.ai'],
      members: [
        {
          id: `${n8(c.index)}-0000-4000-9000-000000000001`,
          investigation_id: invId(c.index),
          user_id: OWNER_ID,
          member_role: 'lead',
          created_at: createdAt,
          user_email: 'investigator@cybersleuth.ai',
          user_name: OWNER_NAME,
        },
      ],
      evidence: evidenceItems,
      case_profile: {
        source: 'CASE_LIBRARY',
        investigation_status: c.investigationStatus,
        location: c.location,
        date_range: c.dateRange,
        background: c.background,
        objectives: c.objectives,
        references: c.references,
        entities: c.entities,
        relationships: c.relationships,
        techniques: c.forensicTechniques,
        limitations: c.limitations,
        outcome: c.outcome,
        lessons: c.lessons,
        synthetic_notice:
          'Evidence rows in this case are SYNTHETIC TRAINING DATA derived from the public record; they are not authentic original evidence.',
      },
    }
    snapshot.evidence[invId(c.index)] = allItems

    c.evidence.forEach((e, i) => {
      snapshot.analysisResults.push({
        id: anId(c.index, i),
        evidence_id: evId(c.index, i),
        investigation_id: invId(c.index),
        module: e.module,
        status: 'completed',
        created_at: createdAt,
        result_data: {
          mime: e.mime,
          module: e.module,
          reason: null,
          sha256: evidenceItems[i].sha256_hash,
          status: 'completed',
          summary: e.summary,
          filename: e.filename,
          findings: e.findings,
          timeline: c.timeline.map((t) => ({ timestamp: t.timestamp, label: t.label })),
          metadata: {
            demo: true,
            classification: 'SYNTHETIC-TRAINING',
            library_case: c.caseId,
            description: e.description,
            confidence: c.timeline[0]?.confidence,
          },
        },
      })
    })

    snapshot.reports.push({
      id: rpId(c.index),
      investigation_id: invId(c.index),
      title: `${c.caseId} — ${c.name} — Case Library Report`,
      status: 'ready',
      storage_path: `reports/${invId(c.index)}/${c.caseId}.pdf`,
      file_size: 28_672,
      sha256_hash: hex64(c.caseId + '-library-report'),
      generated_by: OWNER_ID,
      generated_at: createdAt,
      metadata: {
        analysis_count: c.evidence.length,
        evidence_count: evidenceItems.length,
        correlation_count: c.relationships.length,
        demo: true,
        library_case: true,
      },
      download_url: `/api/reports/${c.caseId}/download`,
    })
  }

  // Keep dashboard aggregates consistent.
  const dash = snapshot.dashboard
  if (dash) {
    const allEvidence = CASE_LIBRARY.flatMap((c) => c.evidence)
    dash.total_investigations = (dash.total_investigations || 0) + CASE_LIBRARY.length
    dash.active_investigations =
      (dash.active_investigations || 0) + CASE_LIBRARY.filter((c) => c.appStatus === 'active').length
    dash.evidence_files = (dash.evidence_files || 0) + allEvidence.length + TRAINING_FILES.length
    dash.analysis_runs = (dash.analysis_runs || 0) + allEvidence.length
    dash.pending_reviews =
      (dash.pending_reviews || 0) + CASE_LIBRARY.filter((c) => c.appStatus === 'review').length
    dash.total_evidence_bytes =
      (dash.total_evidence_bytes || 0) +
      allEvidence.reduce((sum, e) => sum + e.size, 0) +
      TRAINING_FILES.reduce((sum, t) => sum + t.size, 0)
    dash.module_runs = { ...(dash.module_runs || {}) }
    for (const e of allEvidence) {
      dash.module_runs[e.module] = (dash.module_runs[e.module] || 0) + 1
    }
    dash.recent_investigations = [
      ...CASE_LIBRARY.map((c) => snapshot.investigations[invId(c.index)]),
      ...(dash.recent_investigations || []),
    ].slice(0, 8)
  }
}
