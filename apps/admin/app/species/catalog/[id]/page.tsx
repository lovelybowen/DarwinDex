import { redirect } from 'next/navigation'

export default async function SpeciesRedirect({
  params,
  searchParams,
}: PageProps<'/species/catalog/[id]'>) {
  const { id } = await params
  const query = new URLSearchParams()
  const values = await searchParams
  for (const key of ['name', 'lang', 'tab']) {
    const value = values[key]
    if (typeof value === 'string') query.set(key, value)
  }
  redirect('/species/catalog/' + encodeURIComponent(id) + '/edit' + (query.size ? '?' + query : ''))
}
