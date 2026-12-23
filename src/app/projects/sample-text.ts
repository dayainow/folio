const sample = new Map([
  ["제품 출시 예시","Product launch"],
  ["제품 설계","Product design"],
  ["인터뷰 결과 정리","Summarize interviews"],
  ["첫 화면 흐름 검토","Review the onboarding flow"],
  ["제품 개발","Development"],
  ["검색 화면 구현","Build the search page"],
  ["모바일 레이아웃 조정","Adjust the mobile layout"],
  ["키보드 탐색 점검","Check keyboard navigation"],
  ["출시 준비","Launch preparation"],
  ["사용 안내서 작성","Write the user guide"],
  ["출시 승인","Approve the launch"],
  ["소라","Sora"], ["준","Jun"],
  ["출시 점검","Launch checklist"], ["진행 및 검토","In progress and review"],
  ["예시 업무입니다. 변경 사항은 이 브라우저의 초안으로 저장됩니다.","Sample task. Changes are saved as a local draft."],
]);
export function sampleText(value:string) {
  return sample.get(value) ?? value;
}
