// Keep the original query encoding, including repeated parameters and signed links.
function stripTracking(value) {
  if (!/^https?:\/\//i.test(value)) return value;
  const hash = value.indexOf("#"),
    end = hash < 0 ? value.length : hash;
  const start = value.indexOf("?");
  if (start < 0 || start >= end) return value;
  const fields = value.slice(start + 1, end).split("&");
  const key = (part) => part.split("=", 1)[0];
  if (
    fields.some((p) =>
      /^(?:[a-z0-9-]*signature|sig|token|code|state|access_token|x-amz-.+|x-goog-.+)$/i.test(
        key(p),
      ),
    )
  )
    return value;
  const kept = fields.filter(
    (p) =>
      !/^(?:utm_[a-z0-9_]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ttclid|twclid|gbraid|wbraid)$/i.test(
        key(p),
      ),
  );
  if (kept.length === fields.length) return value;
  return (
    value.slice(0, start) +
    (kept.length ? "?" + kept.join("&") : "") +
    value.slice(end)
  );
}
