import {
  Body, Container, Head, Html, Preview, Text, Heading, Hr, Button,
} from '@react-email/components'

// Generic "something happened" email used by lib/notify.ts.
export default function NotificationEmail({
  title,
  body,
  url,
  buttonText = 'View on Indaba Cart',
  manageUrl,
}: {
  title: string
  body: string
  url: string
  buttonText?: string
  manageUrl?: string
}) {
  return (
    <Html>
      <Head />
      <Preview>{title}</Preview>
      <Body style={{ fontFamily: 'Arial, sans-serif', background: '#F5F5F5' }}>
        <Container style={{ maxWidth: 600, margin: '0 auto', padding: 20 }}>
          <div style={{ background: '#006D6B', padding: '20px', borderRadius: '8px 8px 0 0', textAlign: 'center' }}>
            <Heading style={{ color: '#FABB02', margin: 0, fontSize: 24 }}>
              Indaba Cart
            </Heading>
          </div>
          <div style={{ background: '#fff', padding: 24, borderRadius: '0 0 8px 8px' }}>
            <Heading style={{ color: '#006D6B', fontSize: 20 }}>{title}</Heading>
            {body.split('\n').map((line, i) => (
              <Text key={i}>{line}</Text>
            ))}
            <div style={{ textAlign: 'center', margin: '20px 0' }}>
              <Button
                href={url}
                style={{
                  background: '#006D6B',
                  color: '#fff',
                  padding: '12px 24px',
                  borderRadius: 8,
                  fontWeight: 'bold',
                  textDecoration: 'none',
                }}
              >
                {buttonText}
              </Button>
            </div>
            {manageUrl && (
              <>
                <Hr />
                <Text style={{ color: '#666', fontSize: 12 }}>
                  Don&apos;t want these emails? Turn them off under{' '}
                  <a href={manageUrl} style={{ color: '#006D6B' }}>Your Account → Login &amp; Security</a>.
                  You&apos;ll still see everything under the bell on the site.
                </Text>
              </>
            )}
          </div>
        </Container>
      </Body>
    </Html>
  )
}
