import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:9595').replace(/\/$/, '');
const PROFILE = (__ENV.PROFILE || 'load').toLowerCase();
const TARGET_VUS = Number(__ENV.TARGET_VUS || 50);
const MID_VUS = Math.max(1, Math.floor(TARGET_VUS / 2));
const HEALTH_P95_MS = Number(__ENV.HEALTH_P95_MS || 500);
const CORE_P95_MS = Number(__ENV.CORE_P95_MS || 500);

const TEST_USERNAME = __ENV.TEST_USERNAME || '';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || '';
const EXAM_SESSION_ID = __ENV.EXAM_SESSION_ID || '';
const QUESTION_ID = __ENV.QUESTION_ID || '';
const OPTION_ID = __ENV.OPTION_ID || '';

const healthDuration = new Trend('nfr_health_ms', true);
const authMeDuration = new Trend('nfr_auth_me_ms', true);
const classesMyDuration = new Trend('nfr_classes_my_ms', true);
const examsMeDuration = new Trend('nfr_exams_me_ms', true);
const autosaveDuration = new Trend('nfr_exam_autosave_ms', true);

const stages =
  PROFILE === 'smoke'
    ? [
        { duration: '10s', target: 5 },
        { duration: '15s', target: 5 },
        { duration: '5s', target: 0 },
      ]
    : [
        { duration: '20s', target: MID_VUS },
        { duration: '40s', target: MID_VUS },
        { duration: '20s', target: TARGET_VUS },
        { duration: '40s', target: TARGET_VUS },
        { duration: '15s', target: 0 },
      ];

export const options = {
  stages,
  thresholds: {
    'http_req_duration{endpoint:health}': [`p(95)<${HEALTH_P95_MS}`],
    'http_req_duration{endpoint:core_api}': [`p(95)<${CORE_P95_MS}`],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  const maxVus = PROFILE === 'smoke' ? 5 : TARGET_VUS;
  console.log(
    `[SETUP] Target=${BASE_URL} | Profile=${PROFILE.toUpperCase()} | MaxVUs=${maxVus} | Health<${HEALTH_P95_MS}ms | Core<${CORE_P95_MS}ms`,
  );

  const healthRes = http.get(`${BASE_URL}/api/health`, {
    tags: { endpoint: 'health' },
  });
  check(healthRes, {
    'setup healthcheck status 200': (r) => r.status === 200,
  });

  if (!TEST_USERNAME || !TEST_PASSWORD) {
    console.log('[SETUP] Auth=SKIPPED (running health_probe only)');
    return { accessToken: null, role: null };
  }

  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({
      username: TEST_USERNAME,
      password: TEST_PASSWORD,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'core_api', route: 'auth_login' },
    },
  );

  const loginOk = check(loginRes, {
    'setup login status 200': (r) => r.status === 200,
    'setup login returns accessToken': (r) =>
      r.status === 200 && Boolean(r.body) && Boolean(r.json('data.accessToken')),
  });

  if (!loginOk) {
    console.log(
      `[SETUP] Auth=FAILED (HTTP ${loginRes.status}) -> running health_probe only`,
    );
    return { accessToken: null, role: null };
  }

  const role = loginRes.json('data.user.role') || 'UNKNOWN';
  console.log(`[SETUP] Auth=OK (role=${role})`);

  return {
    accessToken: loginRes.json('data.accessToken'),
    role,
  };
}

export default function (data) {
  group('health_probe', () => {
    const res = http.get(`${BASE_URL}/api/health`, {
      tags: { endpoint: 'health' },
    });
    healthDuration.add(res.timings.duration);
    check(res, {
      'health status is 200': (r) => r.status === 200,
    });
  });

  if (data && data.accessToken) {
    group('authenticated_core_api', () => {
      const params = {
        headers: {
          Authorization: `Bearer ${data.accessToken}`,
          'Content-Type': 'application/json',
        },
      };

      const meRes = http.get(`${BASE_URL}/api/auth/me`, {
        ...params,
        tags: { endpoint: 'core_api', route: 'auth_me' },
      });
      authMeDuration.add(meRes.timings.duration);
      check(meRes, {
        'GET /api/auth/me -> 200': (r) => r.status === 200,
        'GET /api/auth/me -> success=true': (r) =>
          r.status === 200 && Boolean(r.body) && r.json('success') === true,
      });

      const classesRes = http.get(`${BASE_URL}/api/classes/my`, {
        ...params,
        tags: { endpoint: 'core_api', route: 'classes_my' },
      });
      classesMyDuration.add(classesRes.timings.duration);
      check(classesRes, {
        'GET /api/classes/my -> 200': (r) => r.status === 200,
        'GET /api/classes/my -> success=true': (r) =>
          r.status === 200 && Boolean(r.body) && r.json('success') === true,
      });

      if (data.role === 'STUDENT') {
        const examsRes = http.get(`${BASE_URL}/api/exams/me`, {
          ...params,
          tags: { endpoint: 'core_api', route: 'exams_me' },
        });
        examsMeDuration.add(examsRes.timings.duration);
        check(examsRes, {
          'GET /api/exams/me -> 200': (r) => r.status === 200,
          'GET /api/exams/me -> success=true': (r) =>
            r.status === 200 && Boolean(r.body) && r.json('success') === true,
        });

        if (EXAM_SESSION_ID && QUESTION_ID) {
          const autosavePayload = JSON.stringify({
            answers: [
              {
                questionId: QUESTION_ID,
                optionId: OPTION_ID || null,
                optionIds: OPTION_ID ? [OPTION_ID] : [],
              },
            ],
          });
          const saveRes = http.put(
            `${BASE_URL}/api/exam-sessions/${EXAM_SESSION_ID}/answers`,
            autosavePayload,
            {
              ...params,
              tags: { endpoint: 'core_api', route: 'exam_autosave' },
            },
          );
          autosaveDuration.add(saveRes.timings.duration);
          check(saveRes, {
            'PUT /api/exam-sessions/:id/answers -> 200': (r) =>
              r.status === 200,
          });
        }
      }
    });
  }

  // Realistic user think-time (2-4s between navigation bursts)
  sleep(2 + Math.random() * 2);
}

const padRight = (text, len) => String(text).padEnd(len, ' ');
const padLeft = (text, len) => String(text).padStart(len, ' ');
const fmtNum = (val, digits = 2) =>
  typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : 'N/A';

const statusBadge = (metric, fallbackPass) => {
  if (metric && metric.thresholds) {
    const allOk = Object.values(metric.thresholds).every((t) => t.ok);
    return allOk ? '[PASS]' : '[FAIL]';
  }
  return fallbackPass ? '[PASS]' : '[FAIL]';
};

export function handleSummary(data) {
  const m = data.metrics || {};
  const durationSec = (data.state?.testRunDurationMs || 0) / 1000;
  const vusMax = m.vus_max?.values?.max ?? m.vus_max?.values?.value ?? 0;
  const totalReqs = m.http_reqs?.values?.count ?? 0;
  const rps = m.http_reqs?.values?.rate ?? 0;

  const healthP95 = m['http_req_duration{endpoint:health}']?.values?.['p(95)'];
  const coreP95 = m['http_req_duration{endpoint:core_api}']?.values?.['p(95)'];
  const failRate = (m.http_req_failed?.values?.rate ?? 0) * 100;
  const checkRate = (m.checks?.values?.rate ?? 0) * 100;
  const checkPasses = m.checks?.values?.passes ?? 0;
  const checkTotal = checkPasses + (m.checks?.values?.fails ?? 0);

  const nfrRows = [
    {
      name: 'Healthcheck p(95)',
      target: `< ${HEALTH_P95_MS} ms`,
      actual: `${fmtNum(healthP95)} ms`,
      status: statusBadge(
        m['http_req_duration{endpoint:health}'],
        typeof healthP95 === 'number' && healthP95 < HEALTH_P95_MS,
      ),
    },
    {
      name: 'Core API p(95)',
      target: `< ${CORE_P95_MS} ms`,
      actual: typeof coreP95 === 'number' ? `${fmtNum(coreP95)} ms` : 'N/A',
      status: statusBadge(
        m['http_req_duration{endpoint:core_api}'],
        typeof coreP95 !== 'number' || coreP95 < CORE_P95_MS,
      ),
    },
    {
      name: 'HTTP Error Rate',
      target: '< 1.00 %',
      actual: `${fmtNum(failRate)} %`,
      status: statusBadge(m.http_req_failed, failRate < 1),
    },
    {
      name: 'Assertion Checks',
      target: '> 99.00 %',
      actual: `${fmtNum(checkRate)} % (${checkPasses}/${checkTotal})`,
      status: statusBadge(m.checks, checkRate > 99),
    },
  ];

  const endpointRows = [
    { label: 'GET  /api/health', values: m.nfr_health_ms?.values },
    { label: 'GET  /api/auth/me', values: m.nfr_auth_me_ms?.values },
    { label: 'GET  /api/classes/my', values: m.nfr_classes_my_ms?.values },
    { label: 'GET  /api/exams/me', values: m.nfr_exams_me_ms?.values },
    {
      label: 'PUT  /api/exam-sessions/:id/answers',
      values: m.nfr_exam_autosave_ms?.values,
    },
  ].filter((row) => row.values && typeof row.values.avg === 'number');

  const allPassed = nfrRows.every((r) => r.status === '[PASS]');
  const line = '='.repeat(76);
  const subline = '-'.repeat(76);

  const out = [
    '',
    line,
    '  HYBRID LMS - K6 LOAD & LATENCY REPORT (Section 2.3.3.3)',
    line,
    `  Target URL : ${BASE_URL}`,
    `  Profile    : ${PROFILE.toUpperCase()} | Peak VUs: ${vusMax} | Duration: ${fmtNum(durationSec, 1)}s`,
    `  Throughput : ${totalReqs} requests (${fmtNum(rps, 1)} req/s)`,
    subline,
    `  ${padRight('NFR Criterion', 24)} ${padRight('Threshold', 12)} ${padRight('Measured', 24)} Status`,
    subline,
    ...nfrRows.map(
      (r) =>
        `  ${padRight(r.name, 24)} ${padRight(r.target, 12)} ${padRight(r.actual, 24)} ${r.status}`,
    ),
    subline,
    `  ${padRight('Endpoint Latency (ms)', 36)} ${padLeft('avg', 8)} ${padLeft('p(90)', 8)} ${padLeft('p(95)', 8)} ${padLeft('max', 8)}`,
    subline,
    ...endpointRows.map(
      (r) =>
        `  ${padRight(r.label, 36)} ${padLeft(fmtNum(r.values.avg, 1), 8)} ${padLeft(fmtNum(r.values['p(90)'], 1), 8)} ${padLeft(fmtNum(r.values['p(95)'], 1), 8)} ${padLeft(fmtNum(r.values.max, 1), 8)}`,
    ),
    line,
    `  VERDICT: ${allPassed ? 'ALL NFR THRESHOLDS PASSED' : 'ONE OR MORE NFR THRESHOLDS FAILED'}`,
    line,
    '',
  ].join('\n');

  return {
    stdout: out,
  };
}
