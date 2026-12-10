
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageSize = 5 * 1024 * 1024;

const receiptSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    amount: { type: "number" },
    date: { type: "string" },
    category: { type: "string" },
    confidence: { type: "string" },
  },
  required: ["name", "amount", "date", "category", "confidence"],
};

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!apiKey || !supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Server configuration is incomplete. Check your environment variables." },
        { status: 500 }
      );
    }

    // Verify the logged-in user.
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Please log in before scanning a receipt." },
        { status: 401 }
      );
    }

    const accessToken = authorization.slice(7);

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: userData, error: authError } =
      await supabase.auth.getUser(accessToken);

    if (authError || !userData.user) {
      return NextResponse.json(
        { error: "Your session has expired. Please log in again." },
        { status: 401 }
      );
    }

    // Validate the uploaded receipt.
    const body = await request.json();
    const { image, mimeType } = body;

    if (
      typeof image !== "string" ||
      !allowedTypes.includes(mimeType)
    ) {
      return NextResponse.json(
        { error: "Please upload a JPG, PNG, or WebP receipt image." },
        { status: 400 }
      );
    }

    const imageBuffer = Buffer.from(image, "base64");

    if (!imageBuffer.length || imageBuffer.length > maxImageSize) {
      return NextResponse.json(
        { error: "The receipt image must be smaller than 5 MB." },
        { status: 400 }
      );
    }

    // Connect to Gemini using the newer Interactions API.
    const ai = new GoogleGenAI({ apiKey });

    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: [
        {
          type: "text",
          text: `
Read this receipt carefully and extract its details.

Return:
- name: short merchant or shop name
- amount: final total paid, as a positive number
- date: date in YYYY-MM-DD format, or empty string
- category: exactly one of Food, Transport, Shopping,
  Entertainment, Education, Health, Bills, Other
- confidence: high, medium, or low

Do not invent missing information.
If the amount is unreadable, return 0.
          `,
        },
        {
          type: "image",
          data: imageBuffer.toString("base64"),
          mime_type: mimeType,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: receiptSchema,
      },
    });

    const responseText = interaction.output_text;

    if (!responseText) {
      throw new Error("Gemini returned an empty response. Please try again.");
    }

    const result = JSON.parse(responseText);

    const validCategories = [
      "Food",
      "Transport",
      "Shopping",
      "Entertainment",
      "Education",
      "Health",
      "Bills",
      "Other",
    ];

    const amount = Number(result.amount);

    if (
      typeof result.name !== "string" ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      typeof result.date !== "string"
    ) {
      throw new Error("The receipt details could not be understood. Try a clearer photo.");
    }

    return NextResponse.json({
      name: result.name.trim().slice(0, 100),
      amount,
      date: /^\d{4}-\d{2}-\d{2}$/.test(result.date)
        ? result.date
        : "",
      category: validCategories.includes(result.category)
        ? result.category
        : "Other",
      confidence: ["high", "medium", "low"].includes(result.confidence)
        ? result.confidence
        : "low",
    });
  } catch (error: unknown) {
    console.error("Receipt scanner error:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Something went wrong while scanning the receipt.";

    return NextResponse.json(
      { error: message },
      { status: 502 }
    );
  }
}
