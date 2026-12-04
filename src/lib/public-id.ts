export function publicUser(row: { publicId: string; name: string; email: string; phone: string; role: string; marketingOptIn: boolean; createdAt: Date }) {
  return { id: row.publicId, name: row.name, email: row.email, phone: row.phone, role: row.role, marketingOptIn: row.marketingOptIn, createdAt: row.createdAt.toISOString() };
}
export function publicAddress<T extends { publicId: string }>(row: T) { const { publicId, ...rest } = row; return { ...rest, id: publicId }; }
export function publicList<T extends { publicId: string }>(row: T) { const { publicId, ...rest } = row; return { ...rest, id: publicId }; }
export function publicRun<T extends { publicId: string }>(row: T) { const { publicId, ...rest } = row; return { ...rest, id: publicId }; }
export function publicPaymentMethod<T extends { publicId: string }>(row: T) { const { publicId, ...rest } = row; return { ...rest, id: publicId }; }
