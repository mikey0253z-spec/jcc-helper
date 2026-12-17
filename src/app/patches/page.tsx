import { redirect } from 'next/navigation';

/** 版本解读已并入官方公告页的顶部标签，旧地址保留跳转兼容。 */
export default async function PatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams({ tab: 'patches' });
  if (params.season) query.set('season', params.season);
  redirect(`/notices?${query.toString()}`);
}
