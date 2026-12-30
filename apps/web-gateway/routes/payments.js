import express from "express";
import crypto from "crypto";

function hashCode(raw) {
  return crypto.createHash("sha256").update(String(raw || "").trim().toUpperCase()).digest("hex");
}

function generateOxxoPin() {
  return String(crypto.randomInt(100000000000, 999999999999));
}

export function createPaymentsRouter({ pgPool, authenticate, enforceOrigin }) {
  const router = express.Router();

  // POST /api/payments/oxxo - Create a pending OXXO Pay PIN voucher
  router.post("/payments/oxxo", enforceOrigin, authenticate, async (req, res) => {
    try {
      const userId = req.user?.id || req.user?.userId;
      const amount = Number(req.body?.amountMxn);
      if (!userId || !Number.isFinite(amount) || amount < 50 || amount > 10000) {
        return res.status(400).json({ ok: false, error: "INVALID_AMOUNT" });
      }
      const pin = generateOxxoPin();
      const expiresAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      if (pgPool) {
        const result = await pgPool.query(
          `INSERT INTO payment_vouchers (user_id, provider, reference_pin, amount_mxn, status, expires_at)
           VALUES ($1, 'oxxo_pay', $2, $3, 'pending', $4)
           RETURNING id, reference_pin, amount_mxn, status, expires_at`,
          [userId, pin, amount, expiresAt.toISOString()],
        );
        return res.json({ ok: true, voucher: result.rows[0] });
      }
      return res.json({
        ok: true,
        voucher: { reference_pin: pin, amount_mxn: amount, status: "pending", expires_at: expiresAt.toISOString() },
      });
    } catch (err) {
      console.error("[payments] oxxo error:", err);
      return res.status(500).json({ ok: false, error: "OXXO_VOUCHER_FAILED" });
    }
  });

  // POST /api/payments/gift-card/redeem - Redeem prepaid, promo_free, or deposit_match card
  router.post("/payments/gift-card/redeem", enforceOrigin, authenticate, async (req, res) => {
    try {
      const userId = req.user?.id || req.user?.userId;
      const rawCode = String(req.body?.code || "").trim().toUpperCase();
      if (!userId || rawCode.length < 4) {
        return res.status(400).json({ ok: false, error: "INVALID_CODE" });
      }
      if (!pgPool) {
        return res.status(503).json({ ok: false, error: "DB_UNAVAILABLE" });
      }
      const codeHash = hashCode(rawCode);
      const client = await pgPool.connect();
      try {
        await client.query("BEGIN");
        const found = await client.query(
          `SELECT id, amount_mxn, card_type, min_deposit_mxn, bonus_mxn, status, expires_at
           FROM gift_cards
           WHERE code_hash = $1
           FOR UPDATE`,
          [codeHash],
        );
        if (found.rowCount === 0) {
          await client.query("ROLLBACK");
          return res.status(404).json({ ok: false, error: "GIFT_CARD_NOT_FOUND" });
        }
        const card = found.rows[0];
        if (card.status !== "active" || (card.expires_at && new Date(card.expires_at) < new Date())) {
          await client.query("ROLLBACK");
          return res.status(409).json({ ok: false, error: "GIFT_CARD_UNAVAILABLE" });
        }
        await client.query(
          `UPDATE gift_cards
           SET status = 'redeemed', redeemed_by_user_id = $1, redeemed_at = NOW()
           WHERE id = $2`,
          [userId, card.id],
        );
        await client.query(
          `INSERT INTO payment_vouchers (user_id, provider, amount_mxn, bonus_mxn, status, paid_at)
           VALUES ($1, 'gift_card', $2, $3, 'paid', NOW())`,
          [userId, card.amount_mxn, card.bonus_mxn || 0],
        );
        await client.query("COMMIT");
        return res.json({
          ok: true,
          cardType: card.card_type,
          amountMxn: Number(card.amount_mxn),
          bonusMxn: Number(card.bonus_mxn || 0),
        });
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    } catch (err) {
      console.error("[payments] gift-card error:", err);
      return res.status(500).json({ ok: false, error: "GIFT_CARD_REDEEM_FAILED" });
    }
  });

  return router;
}
