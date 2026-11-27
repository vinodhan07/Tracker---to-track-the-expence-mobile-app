import { Router, type Response } from 'express';
import { pool } from './db.js';
import { requireAuth, type AuthRequest } from './auth.js';

export const syncRouter = Router();
syncRouter.use(requireAuth);

// Pull all active user records from Neon PostgreSQL
syncRouter.get('/pull', async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  const client = await pool.connect();
  try {
    const [categories, transactions, pendingItems, pendingPayments] = await Promise.all([
      client.query(
        `SELECT id, name, type, icon, color, is_default AS "isDefault"
         FROM categories
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY name ASC`,
        [userId]
      ),
      client.query(
        `SELECT id,
                transaction_type AS "transactionType",
                amount_paise::BIGINT AS "amountPaise",
                title,
                category_id AS "categoryId",
                to_char(transaction_date, 'YYYY-MM-DD') AS "transactionDate",
                time,
                notes,
                person,
                (EXTRACT(EPOCH FROM created_at) * 1000)::BIGINT AS "createdAt",
                (EXTRACT(EPOCH FROM updated_at) * 1000)::BIGINT AS "updatedAt"
         FROM transactions
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY transaction_date DESC, created_at DESC`,
        [userId]
      ),
      client.query(
        `SELECT id,
                person_name AS "personName",
                contact_info AS "contactInfo",
                direction,
                original_amount_paise::BIGINT AS "originalAmountPaise",
                remaining_amount_paise::BIGINT AS "remainingAmountPaise",
                description,
                to_char(created_date, 'YYYY-MM-DD') AS "createdDate",
                to_char(due_date, 'YYYY-MM-DD') AS "dueDate",
                status,
                notes,
                (EXTRACT(EPOCH FROM created_at) * 1000)::BIGINT AS "createdAt",
                (EXTRACT(EPOCH FROM updated_at) * 1000)::BIGINT AS "updatedAt"
         FROM pending_items
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY created_at DESC`,
        [userId]
      ),
      client.query(
        `SELECT id,
                pending_item_id AS "pendingItemId",
                amount_paise::BIGINT AS "amountPaise",
                to_char(payment_date, 'YYYY-MM-DD') AS "paymentDate",
                transaction_id AS "transactionId",
                notes,
                (EXTRACT(EPOCH FROM created_at) * 1000)::BIGINT AS "createdAt"
         FROM pending_payment_history
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [userId]
      ),
    ]);

    res.json({
      categories: categories.rows,
      transactions: transactions.rows.map((r) => ({ ...r, amountPaise: Number(r.amountPaise), createdAt: Number(r.createdAt), updatedAt: Number(r.updatedAt) })),
      pendingItems: pendingItems.rows.map((r) => ({
        ...r,
        originalAmountPaise: Number(r.originalAmountPaise),
        remainingAmountPaise: Number(r.remainingAmountPaise),
        createdAt: Number(r.createdAt),
        updatedAt: Number(r.updatedAt),
      })),
      pendingPayments: pendingPayments.rows.map((r) => ({ ...r, amountPaise: Number(r.amountPaise), createdAt: Number(r.createdAt) })),
    });
  } catch (err) {
    console.error('Sync pull error:', err);
    res.status(500).json({ error: 'Failed to pull cloud data' });
  } finally {
    client.release();
  }
});

// Replace/sync full client snapshot to Neon PostgreSQL
syncRouter.post('/push', async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  const categories = Array.isArray(req.body?.categories) ? req.body.categories : [];
  const transactions = Array.isArray(req.body?.transactions) ? req.body.transactions : [];
  const pendingItems = Array.isArray(req.body?.pendingItems) ? req.body.pendingItems : [];
  const pendingPayments = Array.isArray(req.body?.pendingPayments) ? req.body.pendingPayments : [];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Categories
    const catIds: string[] = [];
    for (const c of categories) {
      catIds.push(c.id);
      await client.query(
        `INSERT INTO categories (id, user_id, name, type, icon, color, is_default, deleted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULL)
         ON CONFLICT (user_id, id) DO UPDATE SET
           name = EXCLUDED.name,
           type = EXCLUDED.type,
           icon = EXCLUDED.icon,
           color = EXCLUDED.color,
           is_default = EXCLUDED.is_default,
           deleted_at = NULL`,
        [c.id, userId, c.name, c.type, c.icon, c.color, Boolean(c.isDefault)]
      );
    }

    // Transactions (only expense / income per finalized schema)
    const txIds: string[] = [];
    for (const t of transactions) {
      if (t.transactionType !== 'expense' && t.transactionType !== 'income') continue;
      txIds.push(t.id);
      await client.query(
        `INSERT INTO transactions (
           id, user_id, transaction_type, amount_paise, title, category_id,
           transaction_date, time, notes, person, deleted_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::DATE, $8, $9, $10, NULL)
         ON CONFLICT (user_id, id) DO UPDATE SET
           transaction_type = EXCLUDED.transaction_type,
           amount_paise = EXCLUDED.amount_paise,
           title = EXCLUDED.title,
           category_id = EXCLUDED.category_id,
           transaction_date = EXCLUDED.transaction_date,
           time = EXCLUDED.time,
           notes = EXCLUDED.notes,
           person = EXCLUDED.person,
           deleted_at = NULL`,
        [
          t.id,
          userId,
          t.transactionType,
          Math.round(Number(t.amountPaise)),
          t.title || '',
          t.categoryId || null,
          t.transactionDate,
          t.time || null,
          t.notes || null,
          t.person || null,
        ]
      );
    }
    if (txIds.length > 0) {
      await client.query(
        `UPDATE transactions SET deleted_at = NOW()
         WHERE user_id = $1 AND deleted_at IS NULL AND NOT (id = ANY($2::TEXT[]))`,
        [userId, txIds]
      );
    } else {
      await client.query(
        `UPDATE transactions SET deleted_at = NOW() WHERE user_id = $1 AND deleted_at IS NULL`,
        [userId]
      );
    }

    // Pending items
    const pendingIds: string[] = [];
    for (const p of pendingItems) {
      pendingIds.push(p.id);
      await client.query(
        `INSERT INTO pending_items (
           id, user_id, person_name, contact_info, direction,
           original_amount_paise, remaining_amount_paise, description,
           created_date, due_date, status, notes, deleted_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::DATE, $10::DATE, $11, $12, NULL)
         ON CONFLICT (user_id, id) DO UPDATE SET
           person_name = EXCLUDED.person_name,
           contact_info = EXCLUDED.contact_info,
           direction = EXCLUDED.direction,
           original_amount_paise = EXCLUDED.original_amount_paise,
           remaining_amount_paise = EXCLUDED.remaining_amount_paise,
           description = EXCLUDED.description,
           created_date = EXCLUDED.created_date,
           due_date = EXCLUDED.due_date,
           status = EXCLUDED.status,
           notes = EXCLUDED.notes,
           deleted_at = NULL`,
        [
          p.id,
          userId,
          p.personName,
          p.contactInfo || null,
          p.direction,
          Math.round(Number(p.originalAmountPaise)),
          Math.round(Number(p.remainingAmountPaise)),
          p.description || '',
          p.createdDate,
          p.dueDate || null,
          p.status,
          p.notes || null,
        ]
      );
    }
    if (pendingIds.length > 0) {
      await client.query(
        `UPDATE pending_items SET deleted_at = NOW()
         WHERE user_id = $1 AND deleted_at IS NULL AND NOT (id = ANY($2::TEXT[]))`,
        [userId, pendingIds]
      );
    } else {
      await client.query(
        `UPDATE pending_items SET deleted_at = NOW() WHERE user_id = $1 AND deleted_at IS NULL`,
        [userId]
      );
    }

    // Pending payment history
    for (const h of pendingPayments) {
      await client.query(
        `INSERT INTO pending_payment_history (
           id, user_id, pending_item_id, amount_paise, payment_date, transaction_id, notes
         )
         VALUES ($1, $2, $3, $4, $5::DATE, $6, $7)
         ON CONFLICT (user_id, id) DO NOTHING`,
        [
          h.id,
          userId,
          h.pendingItemId,
          Math.round(Number(h.amountPaise)),
          h.paymentDate,
          h.transactionId || null,
          h.notes || null,
        ]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true, syncedAt: Date.now() });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Sync push error:', err);
    res.status(500).json({ error: 'Failed to push cloud data' });
  } finally {
    client.release();
  }
});
