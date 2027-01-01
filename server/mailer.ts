import nodemailer from 'nodemailer';
import type { OrderStatus, StoreOrder } from '../src/types/store.ts';

const DEFAULT_NOTIFY_EMAIL = 'kenocontacts@gmail.com';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return Number.isInteger(safe)
    ? `৳${safe.toLocaleString('en-US')}`
    : `৳${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getSmtpConfig() {
  const user = process.env['SMTP_USER']?.trim() ?? '';
  const pass = process.env['SMTP_PASS']?.trim() ?? '';
  const host = process.env['SMTP_HOST']?.trim() || 'smtp.gmail.com';
  const port = Number(process.env['SMTP_PORT'] || 465);
  const from =
    process.env['SMTP_FROM']?.trim() || (user ? `KenoStores <${user}>` : '');
  const notifyEmail =
    process.env['ORDER_NOTIFY_EMAIL']?.trim() || DEFAULT_NOTIFY_EMAIL;

  const configured = Boolean(host && user && pass && from);
  return { configured, host, port, user, pass, from, notifyEmail };
}

function formatLocationHtml(order: StoreOrder): string {
  const lines: string[] = [];
  if (order.division) {
    lines.push(`<p style="margin:0 0 6px;"><strong>Division:</strong> ${escapeHtml(order.division)}</p>`);
  }
  if (order.district) {
    lines.push(`<p style="margin:0 0 6px;"><strong>District:</strong> ${escapeHtml(order.district)}</p>`);
  }
  if (order.upazila) {
    lines.push(`<p style="margin:0 0 6px;"><strong>Upazila / Thana:</strong> ${escapeHtml(order.upazila)}</p>`);
  }
  if (order.postcode) {
    lines.push(`<p style="margin:0 0 6px;"><strong>Postcode:</strong> ${escapeHtml(order.postcode)}</p>`);
  }
  lines.push(`<p style="margin:0;"><strong>Address:</strong> ${escapeHtml(order.deliveryAddress)}</p>`);
  return lines.join('');
}

function buildItemsTableHtml(order: StoreOrder): string {
  const rows = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a;">
          <strong>${escapeHtml(item.name)}</strong><br/>
          <span style="font-size:12px;color:#64748b;">${
            item.colorName && item.colorName !== 'Standard'
              ? `Colour: ${escapeHtml(item.colorName)} · `
              : ''
          }Size: ${escapeHtml(item.size)} · Qty: ${Number(item.quantity)}</span>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a;text-align:right;white-space:nowrap;">
          ${formatMoney(item.price * item.quantity)}
        </td>
      </tr>`
    )
    .join('');

  return `
    <table style="width:100%;border-collapse:collapse;margin-top:12px;">
      <tbody>
        ${rows}
        <tr>
          <td style="padding:12px 8px;border-top:2px solid #0f172a;font-size:15px;font-weight:700;color:#0f172a;">Total (excl. delivery fee)</td>
          <td style="padding:12px 8px;border-top:2px solid #0f172a;font-size:15px;font-weight:700;color:#1d4ed8;text-align:right;">${formatMoney(order.subtotal)}</td>
        </tr>
      </tbody>
    </table>
    <p style="margin:8px 0 0;font-size:12px;color:#64748b;line-height:1.5;">
      Delivery fee depends on your location. KenoStores will confirm the exact delivery fee during the verification call or message.
    </p>
  `;
}

export async function sendOrderPlacedEmails(order: StoreOrder): Promise<{
  emailSentCustomer: boolean;
  emailSentStore: boolean;
}> {
  const smtp = getSmtpConfig();
  if (!smtp.configured) {
    console.info(
      `Order ${order.orderNumber} saved. SMTP credentials not configured; skipped outbound email.`
    );
    return { emailSentCustomer: false, emailSentStore: false };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });

  const customerHtml = `
    <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;background:#ffffff;color:#0f172a;border:1px solid #e2e8f0;border-radius:16px;">
      <h2 style="margin:0 0 6px;color:#0f172a;">Order Verification — ${escapeHtml(order.orderNumber)}</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#475569;">
        Hi ${escapeHtml(order.customerName)}, we have received your order request at <strong>KenoStores</strong>.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;color:#334155;">
        <p style="margin:0 0 6px;"><strong>Status:</strong> Pending Verification</p>
        <p style="margin:0 0 6px;"><strong>Mobile:</strong> ${escapeHtml(order.phone)}</p>
        ${formatLocationHtml(order)}
      </div>
      ${buildItemsTableHtml(order)}
      <p style="margin:18px 0 8px;font-size:13px;color:#334155;line-height:1.5;">
        <strong>Next step:</strong> Our team will call or message you to verify your order and confirm the delivery fee based on your location before dispatch. You can track live status updates anytime in the <strong>Orders</strong> tab inside your Cart page.
      </p>
      <p style="margin:16px 0 0;font-size:12px;color:#64748b;">
        Questions? Call or WhatsApp <strong>01919191877</strong> or email ${escapeHtml(smtp.notifyEmail)}.
      </p>
    </div>
  `;

  const storeHtml = `
    <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;background:#ffffff;color:#0f172a;border:1px solid #e2e8f0;border-radius:16px;">
      <h2 style="margin:0 0 6px;color:#db2777;">New Order Received — ${escapeHtml(order.orderNumber)}</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#475569;">
        A customer just placed an order on KenoStores. Open <strong>/admin &rarr; Orders</strong> to review and confirm it.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;color:#334155;">
        <p style="margin:0 0 6px;"><strong>Customer:</strong> ${escapeHtml(order.customerName)}</p>
        <p style="margin:0 0 6px;"><strong>Email:</strong> ${escapeHtml(order.customerEmail)}</p>
        <p style="margin:0 0 6px;"><strong>Mobile:</strong> ${escapeHtml(order.phone)}</p>
        ${formatLocationHtml(order)}
        ${order.notes ? `<p style="margin:6px 0 0;"><strong>Order Notes:</strong> ${escapeHtml(order.notes)}</p>` : ''}
      </div>
      ${buildItemsTableHtml(order)}
    </div>
  `;

  let emailSentCustomer = false;
  let emailSentStore = false;

  try {
    await transporter.sendMail({
      from: smtp.from,
      to: order.customerEmail,
      subject: `Order Verification: ${order.orderNumber} — KenoStores`,
      html: customerHtml,
    });
    emailSentCustomer = true;
  } catch (err) {
    console.error(
      'Customer verification email failed:',
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    await transporter.sendMail({
      from: smtp.from,
      to: smtp.notifyEmail,
      replyTo: order.customerEmail,
      subject: `New Order ${order.orderNumber} from ${order.customerName} (${formatMoney(order.subtotal)})`,
      html: storeHtml,
    });
    emailSentStore = true;
  } catch (err) {
    console.error(
      'Store new-order email failed:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return { emailSentCustomer, emailSentStore };
}

export async function sendOrderStatusEmail(
  order: StoreOrder,
  status: OrderStatus
): Promise<boolean> {
  const smtp = getSmtpConfig();
  if (!smtp.configured) return false;
  if (status !== 'confirmed' && status !== 'completed' && status !== 'cancelled') {
    return false;
  }

  const label =
    status === 'confirmed'
      ? 'Confirmed'
      : status === 'completed'
      ? 'Completed'
      : 'Cancelled';

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    await transporter.sendMail({
      from: smtp.from,
      to: order.customerEmail,
      subject: `Order ${order.orderNumber} is now ${label} — KenoStores`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff;color:#0f172a;border:1px solid #e2e8f0;border-radius:16px;">
          <h2 style="margin:0 0 8px;">Order ${escapeHtml(order.orderNumber)} — ${label}</h2>
          <p style="margin:0 0 14px;font-size:14px;color:#475569;">
            Hi ${escapeHtml(order.customerName)}, your order status has been updated to <strong>${label}</strong>.
          </p>
          ${buildItemsTableHtml(order)}
          <p style="margin:16px 0 0;font-size:12px;color:#64748b;">
            Questions? Call or WhatsApp <strong>01919191877</strong>.
          </p>
        </div>
      `,
    });
    return true;
  } catch (err) {
    console.error(
      'Order status email failed:',
      err instanceof Error ? err.message : String(err)
    );
    return false;
  }
}
