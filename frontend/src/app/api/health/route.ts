import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "operational",
    service: "nis-iams-frontend",
    timestamp: new Date().toISOString(),
  });
}
