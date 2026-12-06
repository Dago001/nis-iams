import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "15s", target: 10 },
    { duration: "30s", target: 25 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500", "p(99)<1000"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:9080/api/v1";

export default function () {
  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, {
    "health returns 200": (r) => r.status === 200,
    "health status operational": (r) => r.json("status") === "operational",
  });

  const oidcRes = http.get(`${BASE_URL}/auth/oidc/config`);
  check(oidcRes, {
    "oidc config returns 200": (r) => r.status === 200,
    "oidc pkce required": (r) => r.json("data.pkce_required") === true,
  });

  sleep(0.5);
}
