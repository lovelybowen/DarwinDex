export function Contact({ zh }: { zh: boolean }) {
  const recipient = process.env.NEXT_PUBLIC_APPROVED_CONTACT
  const title = zh ? '联系我们' : 'Contact Us'
  return recipient && /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(recipient) ? (
    <a href={'mailto:' + recipient}>{title}</a>
  ) : (
    <span>
      {title} ({zh ? '邮箱待核定' : 'email pending'})
    </span>
  )
}
