import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const buyRequestSchema = z.object({
  buyerUid: z.string().min(1).max(128),
  sellerUid: z.string().max(128).optional().default(''),
  itemId: z.string().min(1).max(128),
  itemTitle: z.string().min(1).max(200),
  priceQnt: z.number().int().min(1).max(100000),
  buyerCurrentTokens: z.number().int().min(0).optional(),
  driveFileUrl: z.string().max(2048).optional(),
  pdfFileName: z.string().max(255).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = buyRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri di acquisto incompleti o non validi', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { itemId, itemTitle, priceQnt, buyerCurrentTokens, driveFileUrl, pdfFileName } =
      parsed.data;

    if (buyerCurrentTokens !== undefined && buyerCurrentTokens < priceQnt) {
      return NextResponse.json(
        {
          error: `Saldo $QNT insufficiente. Richiesti: ${priceQnt}, Disponibili: ${buyerCurrentTokens}`,
        },
        { status: 400 }
      );
    }

    const safeDriveUrl =
      driveFileUrl && /^https?:\/\//i.test(driveFileUrl)
        ? driveFileUrl
        : 'https://drive.google.com';

    return NextResponse.json({
      success: true,
      receiptId: `rcpt-${itemId}-${Date.now()}`,
      message: `Acquisto di "${itemTitle}" validato con successo!`,
      newBuyerBalance:
        buyerCurrentTokens !== undefined ? buyerCurrentTokens - priceQnt : undefined,
      driveFileUrl: safeDriveUrl,
      pdfFileName: pdfFileName || `${itemTitle.replace(/\s+/g, '_')}.pdf`,
      purchasedAt: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Errore durante la validazione della transazione';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
