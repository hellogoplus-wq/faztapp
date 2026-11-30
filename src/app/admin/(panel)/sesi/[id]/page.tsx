import { redirect } from "next/navigation";

// Layar sesi pindah ke portal fotografer.
export default async function OldSessionPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/fotografer/sesi/${(await params).id}`);
}
