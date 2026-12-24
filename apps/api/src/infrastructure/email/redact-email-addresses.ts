// RFC 5321 length limits; they also keep the match linear on long input.
const EMAIL_ADDRESS = /[^\s@<>()[\]:;,"]{1,64}@[^\s@<>()[\]:;,"]{1,255}/gu;

/** SMTP replies quote the recipient, and logs and stored errors must not keep it. */
export function redactEmailAddresses(text: string): string {
  return text.replaceAll(EMAIL_ADDRESS, "[redacted]");
}
