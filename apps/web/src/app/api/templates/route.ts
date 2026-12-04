import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { createTemplateSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const templates = await prisma.timerTemplate.findMany({
    where: {
      OR: [{ isSystem: true }, { userId: session.userId }],
    },
    orderBy: [{ isSystem: "asc" }, { category: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ templates });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid template payload" },
        { status: 400 }
      );
    }

    const template = await prisma.timerTemplate.create({
      data: {
        userId: session.userId,
        name: parsed.data.name,
        description: parsed.data.description ?? "",
        category: parsed.data.category,
        style: parsed.data.style,
        customization: parsed.data.customization,
        isSystem: false,
      },
    });

    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    console.error("[Templates POST Error]", error);
    return NextResponse.json({ error: "Failed to create template" }, { status: 500 });
  }
}
