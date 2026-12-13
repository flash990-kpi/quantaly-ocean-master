import { NextResponse } from 'next/server';

export async function POST() {
  try {
    return NextResponse.json({
      success: true,
      message: 'Trigger notifica demo elaborato',
      fcmConfigured: false,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore invio notifica';
    return NextResponse.json(
      { error: 'Errore invio notifica', details: message },
      { status: 500 }
    );
  }
}
