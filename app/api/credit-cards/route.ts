import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import {
  encryptCard,
  decryptCard,
  detectCardType,
  isLegacyCiphertext,
  isPlausiblePan,
  lastFour,
} from "@/lib/card-crypto";

/** How many cards one donor may keep. Bounds the blast radius of a key leak. */
const MAX_CARDS_PER_USER = 5;

/** MM/YY, and not already expired. */
function parseExpiry(raw: string): { ok: boolean; value: string } {
  const m = /^(\d{2})\s*\/?\s*(\d{2})$/.exec(String(raw).trim());
  if (!m) return { ok: false, value: "" };
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return { ok: false, value: "" };
  // Valid through the last day of the stated month.
  const expiresAt = new Date(Date.UTC(year, month, 1));
  if (expiresAt <= new Date()) return { ok: false, value: "" };
  return { ok: true, value: `${m[1]}/${m[2]}` };
}

/**
 * Display shape of a saved card. `last4` is stored in clear, so listing cards
 * no longer decrypts a PAN on every page load; rows written before that column
 * existed are backfilled lazily, and legacy CBC ciphertext is re-encrypted as
 * authenticated GCM at the same time.
 */
async function toDisplay(card: {
  id: string;
  cardNumber: string;
  cardType: string;
  last4: string | null;
  expiryDate: string;
  cardholderName: string | null;
  isDefault: boolean;
  nickname: string | null;
  createdAt: Date;
}) {
  let last4 = card.last4;

  if (!last4 || isLegacyCiphertext(card.cardNumber)) {
    try {
      const plain = decryptCard(card.cardNumber);
      last4 = lastFour(plain);
      await prisma.creditCard.update({
        where: { id: card.id },
        data: {
          last4,
          ...(isLegacyCiphertext(card.cardNumber)
            ? { cardNumber: encryptCard(plain) }
            : {}),
          cvc: null,
        },
      });
    } catch {
      last4 = null;
    }
  }

  return {
    id: card.id,
    last4: last4 ?? "****",
    cardType: card.cardType,
    expiryDate: card.expiryDate,
    cardholderName: card.cardholderName,
    isDefault: card.isDefault,
    nickname: card.nickname,
    createdAt: card.createdAt,
  };
}

// GET /api/credit-cards — list the caller's saved cards, masked.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cards = await prisma.creditCard.findMany({
    where: { userId: session.user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    take: MAX_CARDS_PER_USER,
  });

  return NextResponse.json({ cards: await Promise.all(cards.map(toDisplay)) });
}

// POST /api/credit-cards — save a card for reuse.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    cardNumber?: string;
    expiryDate?: string;
    cardholderName?: string;
    nickname?: string;
    setAsDefault?: boolean;
    saveConsent?: boolean;
  };

  // Note: no `cvc` field. The donor enters it at payment time and it is never
  // stored — see lib/card-crypto.ts. A client that still posts one is ignored.
  const { cardNumber, expiryDate, cardholderName, nickname, setAsDefault } = body;

  // The donor must have asked for it. Refused here too, because a browser tab
  // opened before the checkbox existed would still post every card it is given.
  if (body.saveConsent !== true) {
    return NextResponse.json({ error: "Consent is required to save a card" }, { status: 400 });
  }

  if (!cardNumber || !expiryDate) {
    return NextResponse.json(
      { error: "cardNumber and expiryDate are required" },
      { status: 400 }
    );
  }

  const clean = String(cardNumber).replace(/\D/g, "");
  if (!isPlausiblePan(clean)) {
    return NextResponse.json({ error: "Invalid card number" }, { status: 400 });
  }

  const expiry = parseExpiry(expiryDate);
  if (!expiry.ok) {
    return NextResponse.json(
      { error: "Invalid or expired expiry date" },
      { status: 400 }
    );
  }

  const last4 = lastFour(clean);
  const cardType = detectCardType(clean);

  // Same brand + last4 + expiry is the same card for our purposes, and this
  // comparison needs no decryption.
  const duplicate = await prisma.creditCard.findFirst({
    where: {
      userId: session.user.id,
      last4,
      cardType,
      expiryDate: expiry.value,
    },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json({ card: { id: duplicate.id }, alreadySaved: true });
  }

  const count = await prisma.creditCard.count({
    where: { userId: session.user.id },
  });
  if (count >= MAX_CARDS_PER_USER) {
    return NextResponse.json(
      { error: `You can save at most ${MAX_CARDS_PER_USER} cards` },
      { status: 409 }
    );
  }

  if (setAsDefault) {
    await prisma.creditCard.updateMany({
      where: { userId: session.user.id },
      data: { isDefault: false },
    });
  }

  const card = await prisma.creditCard.create({
    data: {
      userId: session.user.id,
      cardNumber: encryptCard(clean),
      cardType,
      last4,
      expiryDate: expiry.value,
      cardholderName: cardholderName?.trim() || null,
      nickname: nickname?.trim() || null,
      isDefault: Boolean(setAsDefault) || count === 0,
    },
  });

  return NextResponse.json({
    card: {
      id: card.id,
      last4: card.last4,
      cardType: card.cardType,
      expiryDate: card.expiryDate,
      cardholderName: card.cardholderName,
      isDefault: card.isDefault,
      nickname: card.nickname,
    },
  });
}
