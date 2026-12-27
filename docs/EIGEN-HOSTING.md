# Zelf hosten

De zip bij elke [release](https://github.com/bobvmierlo/HL7-viewer/releases) is een statische site: pak hem
uit en zet de inhoud in de hoofdmap van een eigen (sub)domein. In een submap werkt de site niet.

De belangrijkste beveiligingsregels (CSP en Trusted Types) staan in de pagina's zelf. Een deel werkt
alleen als HTTP-header, zoals de bescherming tegen insluiten in een andere site. Cloudflare leest die uit
het bestand `_headers`; **IIS, nginx en Apache doen dat niet**. Stel ze daar zelf in, zoals hieronder.
Gebruik https: zonder https werkt de site niet offline.

## nginx

```nginx
location / {
  add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; require-trusted-types-for 'script'; trusted-types hl7viewer-sw" always;
  add_header X-Frame-Options "DENY" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "no-referrer" always;
  add_header Cross-Origin-Opener-Policy "same-origin" always;
  try_files $uri $uri.html $uri/index.html /index.html;
}
location = /_headers { return 404; }
```

## IIS (`web.config`)

```xml
<configuration>
  <system.webServer>
    <staticContent>
      <remove fileExtension=".webmanifest" />
      <mimeMap fileExtension=".webmanifest" mimeType="application/manifest+json" />
    </staticContent>
    <httpProtocol>
      <customHeaders>
        <add name="Content-Security-Policy" value="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; require-trusted-types-for 'script'; trusted-types hl7viewer-sw" />
        <add name="X-Frame-Options" value="DENY" />
        <add name="X-Content-Type-Options" value="nosniff" />
        <add name="Referrer-Policy" value="no-referrer" />
        <add name="Cross-Origin-Opener-Policy" value="same-origin" />
      </customHeaders>
    </httpProtocol>
  </system.webServer>
</configuration>
```

## Apache (`mod_headers`)

```apache
Header always set Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; require-trusted-types-for 'script'; trusted-types hl7viewer-sw"
Header always set X-Frame-Options "DENY"
Header always set X-Content-Type-Options "nosniff"
Header always set Referrer-Policy "no-referrer"
Header always set Cross-Origin-Opener-Policy "same-origin"
FallbackResource /index.html
```

## Controleren

```sh
curl -sI https://viewer.example.nl/ | grep -i -E "content-security|x-frame|referrer"
```

Waar de release vandaan komt, is te controleren met de GitHub CLI:

```sh
gh attestation verify interop-viewer-vX.Y.Z.zip --repo bobvmierlo/HL7-viewer
```
