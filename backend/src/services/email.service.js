// Prevent user/database content from injecting HTML.
const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const getTicketUrl = (ticket) => {
  const ticketId = ticket?.id || ticket?.ticket_id;

  if (!ticketId || !Number.isInteger(Number(ticketId))) {
    return null;
  }

  const frontendUrl = (
    process.env.FRONTEND_URL || "http://localhost:8080"
  ).replace(/\/+$/, "");

  return `${frontendUrl}/tickets/${Number(ticketId)}`;
};

const buildTicketRows = (ticket) => {
  if (!ticket) return "";

  const fields = [
    ["Ticket Number", ticket.ticket_number],
    ["Title", ticket.title],
    ["Department", ticket.department_name],
    ["Team", ticket.team_name],
    ["Request Type", ticket.request_type_name],
    ["Priority", ticket.priority],
    ["Status", ticket.status],
  ];

  return fields
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:11px 12px;border-bottom:1px solid #e8edf3;color:#64748b;font-size:13px;width:38%;">
            ${escapeHtml(label)}
          </td>
          <td style="padding:11px 12px;border-bottom:1px solid #e8edf3;color:#1e293b;font-size:13px;font-weight:600;">
            ${escapeHtml(value)}
          </td>
        </tr>
      `
    )
    .join("");
};

const buildHtmlEmail = ({
  subject,
  message,
  recipientName,
  ticket,
  actionUrl,
  testMode,
  originalRecipient,
}) => {
  const safeSubject = escapeHtml(subject || "Support Desk Notification");
  const safeName = escapeHtml(recipientName || "User");
  const safeMessage = escapeHtml(message || "").replace(/\r?\n/g, "<br>");

  const ticketRows = buildTicketRows(ticket);

  const ticketSection = ticketRows
    ? `
      <div style="margin:24px 0 18px;">
        <h3 style="margin:0 0 12px;color:#1e293b;font-size:16px;">
          Ticket Details
        </h3>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
          style="border:1px solid #e8edf3;border-radius:8px;border-collapse:separate;border-spacing:0;overflow:hidden;">
          ${ticketRows}
        </table>
      </div>
    `
    : "";

  const buttonSection = actionUrl
    ? `
      <div style="text-align:center;margin:28px 0;">
        <a href="${escapeHtml(actionUrl)}"
          style="display:inline-block;background:#174a78;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:6px;font-size:14px;font-weight:600;">
          View Ticket Details &rarr;
        </a>
      </div>
    `
    : "";

  const testModeNotice = testMode
    ? `
      <div style="margin-bottom:18px;padding:12px;background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;color:#9a3412;font-size:12px;">
        <strong>TEST MODE</strong><br>
        Original intended recipient: ${escapeHtml(originalRecipient)}
      </div>
    `
    : "";

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${safeSubject}</title>
    </head>

    <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#334155;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background:#f1f5f9;padding:30px 12px;">
        <tr>
          <td align="center">

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
              style="max-width:620px;background:#ffffff;border-radius:10px;overflow:hidden;">

              <tr>
                <td style="background:#174a78;padding:24px 30px;color:#ffffff;">
                  <div style="font-size:23px;font-weight:700;letter-spacing:1px;">
                    HOWELL
                  </div>
                  <div style="font-size:12px;color:#dbeafe;margin-top:5px;">
                    Support Desk | Automated Notification
                  </div>
                </td>
              </tr>

              <tr>
                <td style="padding:32px 30px 20px;">
                  <h1 style="margin:0 0 20px;font-size:23px;line-height:1.35;color:#172554;">
                    ${safeSubject}
                  </h1>

                  <p style="font-size:14px;line-height:1.7;margin:0 0 14px;">
                    Hello <strong>${safeName}</strong>,
                  </p>

                  <p style="font-size:14px;line-height:1.8;color:#475569;margin:0;">
                    ${safeMessage}
                  </p>

                  ${testModeNotice}
                  ${ticketSection}
                  ${buttonSection}

                  <p style="font-size:13px;line-height:1.7;color:#64748b;margin-top:22px;">
                    Thank you,<br>
                    <strong>Howell Support Desk</strong>
                  </p>
                </td>
              </tr>

              <tr>
                <td style="background:#f8fafc;border-top:1px solid #e8edf3;padding:20px 30px;text-align:center;">
                  <p style="margin:0 0 6px;color:#64748b;font-size:11px;">
                    This is an automated notification from Howell Support Desk.
                  </p>
                  <p style="margin:0;color:#94a3b8;font-size:11px;">
                    Please do not reply directly to this email.
                  </p>
                </td>
              </tr>

            </table>

          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
};

const buildPlainTextEmail = ({
  subject,
  message,
  recipientName,
  ticket,
  actionUrl,
  testMode,
  originalRecipient,
}) => {
  const lines = [
    "HOWELL SUPPORT DESK",
    "===================",
    "",
    subject || "Support Desk Notification",
    "",
    `Hello ${recipientName || "User"},`,
    "",
    message || "",
    "",
  ];

  if (ticket) {
    lines.push("TICKET DETAILS");
    lines.push("--------------");

    const fields = [
      ["Ticket Number", ticket.ticket_number],
      ["Title", ticket.title],
      ["Department", ticket.department_name],
      ["Team", ticket.team_name],
      ["Request Type", ticket.request_type_name],
      ["Priority", ticket.priority],
      ["Status", ticket.status],
    ];

    for (const [label, value] of fields) {
      if (value !== null && value !== undefined && value !== "") {
        lines.push(`${label}: ${value}`);
      }
    }
  }

  if (actionUrl) {
    lines.push("", `View Ticket Details: ${actionUrl}`);
  }

  if (testMode) {
    lines.push("", `TEST MODE - Original intended recipient: ${originalRecipient}`);
  }

  lines.push(
    "",
    "Thank you,",
    "Howell Support Desk",
    "",
    "This is an automated notification. Please do not reply directly."
  );

  return lines.join("\n");
};

// Send professional email notification.

export const sendEmail = async ({
  to,
  subject,
  message,
  recipientName,
  ticket,
  actionUrl,
}) => {
  try {
    if (!to) {
      throw new Error("Original database recipient is missing.");
    }

    const apiKey = process.env.BREVO_API_KEY;

    if (!apiKey) {
      throw new Error("BREVO_API_KEY is missing from environment variables.");
    }

    const testMode =
      String(process.env.EMAIL_TEST_MODE).toLowerCase() === "true";

    const testRecipient = process.env.EMAIL_TEST_RECIPIENT;

    if (testMode && !testRecipient) {
      throw new Error("EMAIL_TEST_RECIPIENT is missing from environment variables.");
    }

    const actualRecipient = testMode ? testRecipient : to;

    // Brevo requires a verified sender email address.
    const fromAddress =
      process.env.EMAIL_FROM_ADDRESS ||
      process.env.EMAIL_FROM ||
      process.env.EMAIL_USER;

    if (!fromAddress) {
      throw new Error("EMAIL_FROM_ADDRESS is missing.");
    }

    const emailMatch = fromAddress.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1] : fromAddress;

    const fromName =
      process.env.EMAIL_FROM_NAME || "Howell Support Desk";

    const ticketUrl = actionUrl || getTicketUrl(ticket);

    const templateData = {
      subject,
      message,
      recipientName,
      ticket,
      actionUrl: ticketUrl,
      testMode,
      originalRecipient: to,
    };

    const htmlContent = buildHtmlEmail(templateData);
    const textContent = buildPlainTextEmail(templateData);

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: fromName,
          email: senderEmail,
        },
        to: [
          {
            email: actualRecipient,
            name: recipientName || "User",
          },
        ],
        subject: subject || "Support Desk Notification",
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const responseData = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        `Brevo API error (${response.status}): ${
          responseData.message || JSON.stringify(responseData)
        }`
      );
    }

    console.log("Email accepted by Brevo:", {
      originalRecipient: to,
      actualRecipient,
      testMode,
      messageId: responseData.messageId,
    });

    return {
      messageId: responseData.messageId,
      provider: "brevo",
      accepted: true,
    };
  } catch (error) {
    console.error("Email sending failed:", error.message);
    throw error;
  }
};