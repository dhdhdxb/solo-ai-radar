import { origin } from "@origin/ci";

origin({
  on: {
    pull_request: { branches: ["main"] },
    push: { branches: ["main", "cursor/**"] },
  },
  jobs: {
    build: {
      inputs: ["**"],
      steps: ["npm ci", "npm run typecheck", "npm test", "npm run build"],
    },
  },
});
