import { iso, type Task } from "./model";

type Phase = [string, string, [string, string, number][], string, string];
type Template = { name: [string, string]; phases: Phase[] };

export const templates: Template[] = [
  {
    name: ["소프트웨어 개발", "Software development"],
    phases: [
      [
        "기획과 설계",
        "Plan and design",
        [
          [
            "사용자 요구사항과 완료 기준 합의",
            "Agree on user needs and acceptance criteria",
            2,
          ],
          [
            "화면 흐름과 API 계약 검토",
            "Review user flows and API contracts",
            2,
          ],
        ],
        "개발 범위 확정",
        "Approve scope",
      ],
      [
        "구현",
        "Build",
        [
          [
            "개발 환경과 자동 테스트 구성",
            "Set up development and automated tests",
            1,
          ],
          ["핵심 기능 구현", "Build the core workflow", 5],
          ["코드 검토와 통합 테스트", "Review code and test integrations", 2],
        ],
        "기능 개발 완료",
        "Complete feature development",
      ],
      [
        "검증과 배포",
        "Test and deploy",
        [
          ["인수 시험과 결함 수정", "Run acceptance tests and fix defects", 3],
          ["복구 절차 확인과 운영 배포", "Verify rollback and deploy", 1],
        ],
        "운영 확인 완료",
        "Verify production",
      ],
    ],
  },
  {
    name: ["고객사 구축", "Customer implementation"],
    phases: [
      [
        "착수",
        "Kickoff",
        [
          [
            "고객 담당자와 납품 범위 합의",
            "Agree on scope with the customer",
            1,
          ],
          [
            "서버 사양과 접근 권한 확인",
            "Confirm server requirements and access",
            2,
          ],
        ],
        "현장 준비 확인",
        "Confirm site readiness",
      ],
      [
        "설치와 연동",
        "Installation and integration",
        [
          ["백업과 설치 파일 검증", "Check backups and installation files", 1],
          [
            "서비스 설치와 계정 설정",
            "Install services and configure accounts",
            2,
          ],
          ["고객 시스템 연동 시험", "Test customer integrations", 3],
        ],
        "연동 확인",
        "Verify integration",
      ],
      [
        "검수와 인계",
        "Acceptance and handover",
        [
          [
            "고객 인수 시험과 보완",
            "Run acceptance tests and resolve issues",
            3,
          ],
          [
            "운영자 교육과 매뉴얼 전달",
            "Train operators and deliver manuals",
            1,
          ],
          ["초기 운영 점검", "Monitor initial operations", 2],
        ],
        "고객 검수 완료",
        "Obtain customer sign-off",
      ],
    ],
  },
  {
    name: ["제품 출시", "Product launch"],
    phases: [
      [
        "출시 준비",
        "Prepare launch",
        [
          ["대상 고객과 출시 목표 설정", "Define the audience and goals", 1],
          ["가격과 출시 메시지 확정", "Finalize pricing and messaging", 2],
        ],
        "출시 계획 승인",
        "Approve launch plan",
      ],
      [
        "출시 실행",
        "Launch",
        [
          [
            "소개 페이지와 도움말 작성",
            "Publish the landing page and help guide",
            3,
          ],
          ["가입과 결제 흐름 점검", "Test signup and checkout", 1],
          [
            "출시 공지와 고객 지원 준비",
            "Prepare announcements and support",
            1,
          ],
        ],
        "제품 공개",
        "Go live",
      ],
      [
        "출시 후 점검",
        "Follow-up",
        [
          ["사용 지표와 고객 의견 수집", "Collect usage data and feedback", 3],
          ["개선 우선순위 합의", "Prioritize follow-up work", 1],
        ],
        "출시 회고 완료",
        "Complete launch retrospective",
      ],
    ],
  },
];

export function makePlan(
  template: Template,
  start: string,
  skipWeekends: boolean,
  en: boolean,
  name: string,
) {
  const date = new Date(start + "T12:00:00");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(start) ||
    !Number.isFinite(+date) ||
    iso(date) !== start
  )
    return [];
  const advance = () => {
    date.setDate(date.getDate() + 1);
  };
  function align() {
    while (skipWeekends && [0, 6].includes(date.getDay())) advance();
  }
  align();
  const rows: Task[] = [];
  function append(
    title: string,
    kind: string,
    parent: number | null,
    days: number,
  ) {
    const task: Task = {
      id: rows.length + 1,
      title,
      kind,
      parent,
      start: iso(date),
      end: iso(date),
      description: "",
      owner: "",
      progress: 0,
      status: "Backlog",
      version: 0,
      effort: "",
    };
    for (let n = 1; n < days; n++) {
      advance();
      align();
    }
    task.end = iso(date);
    rows.push(task);
    return task;
  }
  for (const [ko, eng, tasks, gateKo, gateEn] of template.phases) {
    const prefix = name.trim() ? name.trim() + " · " : "";
    const phase = append(prefix + (en ? eng : ko), "Phase", null, 1);
    for (const [label, english, days] of tasks) {
      if (rows.at(-1) !== phase) {
        advance();
        align();
      }
      append(en ? english : label, "Task", phase.id, days);
    }
    phase.end = iso(date);
    append(en ? gateEn : gateKo, "Milestone", phase.id, 1);
    advance();
    align();
  }
  return rows.at(-1)!.end.length === 10 ? rows : [];
}
