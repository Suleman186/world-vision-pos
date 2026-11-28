import { CustomerDetailView } from "@/components/customers/customer-detail-view"

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <CustomerDetailView id={id} />
}
