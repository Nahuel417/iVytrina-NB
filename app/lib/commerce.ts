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
  description: string;
  phone: string;
  social: string;
  status: "pending" | "approved" | "rejected";
  suspended: boolean;
  suspensionReason: string;
  reason: string;
  version: number;
  branches: Branch[];
  actions?: { id: string; actorId: string; action: string; reason: string; createdAt: number }[];
  suspensions?: { id: string; actorId: string; action: string; reason: string; createdAt: number }[];
  owner?: { name: string; email: string };
};

export type CommerceRequestStatus = "received" | "resolved" | "discarded";

export type CommerceRequest = {
  id: string;
  contactName: string;
  commerceName: string;
  email: string;
  whatsapp: string;
  city: string;
  mode: Branch["mode"];
  status: CommerceRequestStatus;
  commerceId: string | null;
  createdAt: number;
  updatedAt: number;
  account: { id: string; name: string; email: string; role: string } | null;
};

export function commerceInput(commerce: Commerce) {
  return {
    name: commerce.name,
    whatsapp: commerce.whatsapp,
    description: commerce.description,
    phone: commerce.phone,
    social: commerce.social,
    version: commerce.version,
    branches: commerce.branches.map(({ id, name, city, mode, address, whatsapp, active }) => ({ id, name, city, mode, address, whatsapp, active })),
  };
}
