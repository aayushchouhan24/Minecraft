# SheryCraft

A Tauri desktop client for Minecraft plus the platform behind it, in one TypeScript monorepo: Next.js site and dashboard, React admin, Node.js backend, Docker server instances on AWS, MongoDB and Redis.

**Live:** https://aayushchouhan-projects.vercel.app/p/sherycraft/

## Tech

TypeScript, Next.js, Tauri, Docker

## Run locally

```bash
pnpm install
pnpm dev
pnpm build
```

Copy `.env.example` to `.env` and fill in the values first.

## Structure

- `apps/`
- `infra/`
- `packages/`
