import Footer from '@/components/footer'
import Navbar from '@/components/navbar'

export const metadata = {
  title: 'Cookie Policy | Khaleej Mandi House',
  description: 'The cookies and similar storage used on the Khaleej Mandi House website, and how to change your choice.',
  alternates: { canonical: 'https://www.khaleejmandi.co.uk/cookies' },
}

// Keep this in step with what the website really uses. After a change, also change version on
// the cookie notice in app/layout.js.
export default function CookiesPage() {
  return (
    <div>
      <Navbar />
      <main className='container mx-auto max-w-3xl container-px py-16 font-source leading-relaxed text-gray-700'>
        <h1 className='font-julius text-3xl text-gray-900'>Cookie Policy</h1>
        <p className='mt-2 text-sm text-gray-500'>Khaleej Mandi House · Last updated 30 December 2026</p>
        <div className='space-y-3'>
          <h2 className='pt-6 text-xl font-bold text-gray-900'>What we use</h2>
          <p>Cookies and browser storage are small pieces of information kept on your device. The necessary items below are always on, because the website needs them. Optional items are used only if you allow them.</p>
          <h2 className='pt-6 text-xl font-bold text-gray-900'>Necessary</h2>
          <ul className='list-disc space-y-2 pl-5'>
            <li><strong>sc_cookie_choice</strong>: Remembering your cookie choice, with a random number for your browser. <em>We ask again after 6 months.</em></li>
            <li><strong>store_token (cookie) and store_session</strong>: Keeping you signed in, if you sign in. <em>7 days for the cookie; store_session until you sign out.</em></li>
            <li><strong>store_cart_…</strong>: Remembering your basket and checkout details. <em>Until you order, empty the basket or clear your browser.</em></li>
            <li><strong>sc_orders_… and guest_order_phone_…</strong>: Following recent orders and filling in your details next time. <em>Until you clear your browser.</em></li>
            <li><strong>sc_address_…, sc_postcode_… and sc_landmark_…</strong>: The address saved in your account page. <em>Until you change it or clear your browser.</em></li>
            <li><strong>sc_consent_v1</strong>: Remembering that you accepted the ordering terms, and your marketing choice. <em>Until you clear your browser.</em></li>
            <li><strong>sc_pending_checkout_…, last_gift_card and reservation_…</strong>: Completing a payment, gift card or booking you have started. <em>Until you close the tab.</em></li>
            <li><strong>Stripe cookies, such as __stripe_mid and __stripe_sid</strong>: Taking card payments and preventing fraud, on payment pages only. <em>Up to 1 year.</em></li>
          </ul>
          <h2 className='pt-6 text-xl font-bold text-gray-900'>Optional</h2>
          <ul className='list-disc space-y-2 pl-5'>
            <li><strong>Analytics: Google Analytics, loaded through Google Tag Manager (_ga and _ga_…)</strong>: Counting visits and orders, and seeing which pages are used. <em>Up to 2 years.</em></li>
            <li><strong>Maps and videos: Google Maps</strong>: Showing our map on the contact page. Google may set its own cookies. <em>Set by Google.</em></li>
          </ul>
          <h2 className='pt-6 text-xl font-bold text-gray-900'>Your choice</h2>
          <p>You can change your mind at any time: <button type="button" data-cookie-settings="" className='underline'>open cookie settings</button>. Refusing optional items does not stop you using the website or ordering.</p>
          <p>We keep a record of each choice for 24 months: a random number for your browser, this website’s address, what you allowed, the time and the policy version. It does not contain your name, email address or IP address. SHOPCUBE LTD keeps these records for us.</p>
          <p>If you stop allowing analytics, the _ga cookies are removed.</p>
          <h2 className='pt-6 text-xl font-bold text-gray-900'>Your browser</h2>
          <p>You can also delete or block cookies and site data in your browser’s settings. If you block necessary items, parts of the website may stop working.</p>
          <h2 className='pt-6 text-xl font-bold text-gray-900'>Contact</h2>
          <p>Khaleej Mandi House, 12-14 Highfield St, Leicester, LE2 1AB. Email <a href='mailto:info@khaleejmandi.co.uk' className='underline'>info@khaleejmandi.co.uk</a> or call <a href='tel:+441165074571' className='underline'>+44 116 507 4571</a>.</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}
