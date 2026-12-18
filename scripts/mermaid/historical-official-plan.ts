export interface OfficialReferenceIdentity {
  slug: string;
  fixtureSha256: string;
  mermaidJsSha256: string;
  mermaidZenumlJsSha256: string;
}

export interface OfficialReferencePlan {
  reuse: string[];
  generate: string[];
}

function indexIdentities(
  identities: readonly OfficialReferenceIdentity[],
): Map<string, OfficialReferenceIdentity> {
  const result = new Map<string, OfficialReferenceIdentity>();
  for (const identity of identities) {
    if (
      !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(identity.slug) ||
      identity.slug === "." ||
      identity.slug === ".." ||
      ![identity.fixtureSha256, identity.mermaidJsSha256, identity.mermaidZenumlJsSha256].every(
        (digest) => /^[a-f0-9]{64}$/.test(digest),
      ) ||
      result.has(identity.slug)
    ) {
      throw new Error("Invalid or duplicate official reference identity");
    }
    result.set(identity.slug, identity);
  }
  return result;
}

// 入力は検証済みの出自から得る。計画自体を画像・receiptの合格証跡にはしない。
export function planOfficialReferences(
  desired: readonly OfficialReferenceIdentity[],
  verifiedExisting: readonly OfficialReferenceIdentity[],
): OfficialReferencePlan {
  const wanted = indexIdentities(desired);
  const existing = indexIdentities(verifiedExisting);
  const result: OfficialReferencePlan = { reuse: [], generate: [] };
  for (const [slug, target] of wanted) {
    const cached = existing.get(slug);
    const matches =
      cached !== undefined &&
      cached.fixtureSha256 === target.fixtureSha256 &&
      cached.mermaidJsSha256 === target.mermaidJsSha256 &&
      cached.mermaidZenumlJsSha256 === target.mermaidZenumlJsSha256;
    (matches ? result.reuse : result.generate).push(slug);
  }
  return result;
}
