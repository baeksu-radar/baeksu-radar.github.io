/* 백수 생존 쌀먹 레이더 — 홈 화면에 추가(설치) 요건을 위한 최소 서비스 워커.
   캐시를 쓰지 않는다: 매일 갱신되는 events.json이 묵은 값으로 보이면 안 되기 때문. */
var SW_VERSION = "radar-sw-v1";

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function () {
  /* 네트워크 그대로 통과 — 오프라인 캐시 없음(데이터 신선도 우선) */
});
