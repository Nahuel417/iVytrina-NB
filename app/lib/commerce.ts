export type Branch = {
  id?: string;
  name: string;
  city: string;
  mode: "storefront" | "delivery";
  address: string;
  whatsapp: string;
  active: boolean;
  effectiveWhatsapp?: string;
};
export type Commerce = {
  id: string;
  ownerId: string;
  name: string;
  whatsapp: string;
  status: "pending" | "approved" | "rejected";
  reason: string;
  version: number;
  branches: Branch[];
  actions?: { id: string; actorId: string; action: string; reason: string; createdAt: number }[];
  owner?: { name: string; email: string };
};

export function commerceInput(commerce: Commerce) {
  return {
    name: commerce.name, whatsapp: commerce.whatsapp, version: commerce.version,
    branches: commerce.branches.map(({ id, name, city, mode, address, whatsapp, active }) => ({ id, name, city, mode, address, whatsapp, active })),
  };
}
