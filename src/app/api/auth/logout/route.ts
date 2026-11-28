import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/login", process.env.APP_URL ?? req.url));
  res.cookies.set("gdeck_session", "", { httpOnly: true, maxAge: 0, path: "/" });
  return res;
}
