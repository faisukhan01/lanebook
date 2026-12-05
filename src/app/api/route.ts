import { NextResponse } from "next/server";

/**
 * Liveness/health probe for container orchestrators (App Runner, ECS/ALB,
 * docker-compose healthcheck, Kubernetes). Deliberately DB-free so it stays
 * green during dependency blips — deep readiness is covered by the workflow
 * engine heartbeats in application logs.
 */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "lanebook-tms",
    version: "0.2.1",
    timestamp: new Date().toISOString(),
  });
}
