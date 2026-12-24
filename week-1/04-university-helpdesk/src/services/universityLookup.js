import { UNIVERSITY_DATASET } from '../data/universityDataset.js';

const TOPIC_ALIASES = Object.freeze({
  attendance: 'attendance',
  'attendance policy': 'attendance',
  'attendance requirement': 'attendance',
  'minimum attendance': 'attendance',

  examination: 'examination',
  examinations: 'examination',
  exam: 'examination',
  exams: 'examination',
  'end-term exam': 'examination',
  'end-term exams': 'examination',
  'end-term examination': 'examination',
  'end-term examinations': 'examination',
  'exam dates': 'examination',
  'exam schedule': 'examination',

  fees: 'fees',
  fee: 'fees',
  'semester fee': 'fees',
  'semester fees': 'fees',
  'fee payment': 'fees',
  'fee deadline': 'fees',
  'tuition fees': 'fees',

  library: 'library',
  'library hours': 'library',
  'library timings': 'library',
  'library schedule': 'library',

  assignments: 'assignments',
  assignment: 'assignments',
  'late assignment': 'assignments',
  'late assignments': 'assignments',
  'late submission': 'assignments',
  'late submissions': 'assignments',
  'assignment penalty': 'assignments',

  scholarship: 'scholarship',
  scholarships: 'scholarship',
  'merit scholarship': 'scholarship',
  'merit scholarships': 'scholarship',
  'scholarship eligibility': 'scholarship',
});

const TOPIC_KEYWORD_PATTERNS = [
  { key: 'attendance', pattern: /\battendance\b/i },
  { key: 'examination', pattern: /\b(?:examinations?|exams?)\b/i },
  { key: 'fees', pattern: /\b(?:fees?|tuition)\b/i },
  { key: 'library', pattern: /\blibrary\b/i },
  {
    key: 'assignments',
    pattern: /\b(?:assignments?|late\s+submissions?)\b/i,
  },
  { key: 'scholarship', pattern: /\bscholarships?\b/i },
];

/**
 * Normalizes a topic input by trimming surrounding whitespace, collapsing
 * internal whitespace, and converting to lowercase.
 */
export function normalizeTopic(topic) {
  if (typeof topic !== 'string') {
    return '';
  }
  return topic.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Looks up university information for a given topic.
 * Handles case differences, extra whitespace, common topic aliases, and unknown topics.
 *
 * @param {string} topic
 * @returns {{ found: boolean, topic: string | null, requestedTopic: string, information: string | null, message: string }}
 */
export function lookupUniversityInformation(topic) {
  const requestedTopic = typeof topic === 'string' ? topic.trim() : '';
  const normalized = normalizeTopic(topic);

  if (!normalized) {
    return {
      found: false,
      topic: null,
      requestedTopic,
      information: null,
      message: 'No university topic was provided.',
    };
  }

  const directMatch = Object.hasOwn(UNIVERSITY_DATASET, normalized)
    ? normalized
    : TOPIC_ALIASES[normalized];

  if (directMatch) {
    return {
      found: true,
      topic: directMatch,
      requestedTopic,
      information: UNIVERSITY_DATASET[directMatch],
      message: UNIVERSITY_DATASET[directMatch],
    };
  }

  const matchedKeys = TOPIC_KEYWORD_PATTERNS.filter(({ pattern }) =>
    pattern.test(normalized)
  ).map(({ key }) => key);

  if (matchedKeys.length === 1) {
    const matchedKey = matchedKeys[0];
    return {
      found: true,
      topic: matchedKey,
      requestedTopic,
      information: UNIVERSITY_DATASET[matchedKey],
      message: UNIVERSITY_DATASET[matchedKey],
    };
  }

  if (matchedKeys.length > 1) {
    const combined = matchedKeys.map((key) => UNIVERSITY_DATASET[key]).join(' ');
    return {
      found: true,
      topic: matchedKeys.join(', '),
      requestedTopic,
      information: combined,
      message: combined,
    };
  }

  return {
    found: false,
    topic: null,
    requestedTopic,
    information: null,
    message: `The university information system does not contain information for "${requestedTopic}".`,
  };
}
