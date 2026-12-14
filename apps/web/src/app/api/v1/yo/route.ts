import { NextResponse } from "next/server";
import { conSesion } from "@/lib/api";

export const GET = conSesion(async (ctx) => NextResponse.json(ctx));
