// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// The name other players see. An email address is private: an account without a name gets a neutral one instead.
export const publicName = (name, id) => {
  const n = String(name ?? "").trim().slice(0, 80);
  return n && !n.includes("@") ? n : `Player ${String(id || "").replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase() || "One"}`;
};
