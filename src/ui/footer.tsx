import { SITE } from "@/site";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <p className="disc">
          Unofficial demo by Sudeep B D. Not affiliated with Zid. It is built around what Zid&apos;s public pages say Zid Voice and the Merchant API do, and uses none of
          Zid&apos;s customer data. Products are read live from a Zid development store set up for this demo; every shopper, phone number and order is synthetic.
        </p>
        <p className="disc">
          Built by Sudeep B D, Software Engineer at Elocity Technologies in Bengaluru, who built an ElevenLabs voice support agent with customer-scoped tools that runs in production.
          Code: <a href={SITE.repo} target="_blank" rel="noreferrer">github.com/SudeepGowda55/offhold</a> (MIT).
        </p>
      </div>
    </footer>
  );
}
