# Companion access and Omni configuration

## Opening Companion over HTTP

After an HTTPS issuer is active, browsers cannot return its Secure session cookie over HTTP. Companion offers the primary HTTPS link before asking for credentials. Select a familiar address and check the hostname and certificate before signing in. Links reopen the same application page without forwarding query parameters or fragments. Restart any interrupted Omni login from Omni.

Under **Companion access → Public URLs**, select **Show this address to everyone on the HTTP sign-in page** for each verified alternative you want listed. Anyone who can reach the public status endpoint can see these hostnames. Leave private addresses unchecked. Sharing does not change the issuer. An HTTP-only installation retains sign-in with an unencrypted connection warning.

Companion has two separate menu items:

- **Companion access** adds and checks Local HTTPS, Tailscale and Cloudflare independently.
  You can configure all three simultaneously. Adding or rechecking a method does not
  change the canonical identity-provider URL used by Omni.
- **Omni configuration** requires a verified access method. Select the method Omni
  will use, explicitly accept any issuer change, then configure Omni’s sign-in and
  backup settings using the automatically filled endpoints.

No additional container, Docker flag, environment variable, port or privilege is
required. Keep the existing appdata mount across updates.

## Companion access

Each method has its own card with its address, last verification time and a check
button. Local HTTPS also offers a public certificate download when Companion
created its certificate. A failed check marks that method as needing verification;
other methods and the active issuer remain unchanged.

Choose **Add Local HTTPS**, **Add Tailscale** or **Add Cloudflare**:

1. **Prepare HTTPS.** Local setup creates a private certificate on the existing
   web port. Download its public CA, install it on browser devices and in the trust
   store used by Omni, and confirm the HTTPS page opens without a warning. Cloudflare
   and Tailscale guide you through browser authorization and configure their routes.
2. **Verify and save.** Companion checks HTTPS, installation identity, OpenID
   discovery and signing keys before saving the method. Other configured methods
   remain available. This step does not activate or migrate the Omni issuer.

Use **Manage** to verify an existing method or return to its setup, and **Check**
to repeat its live verification. To update a saved Companion URL, open **Manage**,
expand **Advanced settings**, edit **Companion HTTPS address**, and choose **Save
access method**. For Cloudflare, saving creates DNS for a subdomain of the approved
zone and adds its route to the existing tunnel, preserving old hostnames and the
Omni address. The backup endpoint follows the chosen Companion URL. Conflicting DNS records are not overwritten.
For Tailscale, saving renames the device within its current tailnet and updates
all three HTTPS endpoints. The old Tailscale hostname stops working. If it is
Omni’s active issuer, select another verified access method for Omni first.
Make the change through Local HTTPS or Cloudflare so the page stays connected.
Saving waits for provider configuration and HTTPS verification before recording
verified access. If propagation takes longer, retry saving; completed provider
changes are retained. Local HTTPS URL edits still require existing routing.
Methods from older configurations appear as
**Needs verification** until successfully checked. The old /identity page remains
an alias for Omni configuration; new links use /access and /omni-configuration.

Cloudflare and Tailscale have independent provider state. Adding Tailscale keeps
an existing Cloudflare tunnel running, including after a Companion restart.
Switching Omni’s selected method does not delete tunnels, revoke provider grants
or stop your other access methods.

## Rehearse a router change or provider outage

Keep this section offline. While everything works, prepare **Local HTTPS**
on a stable LAN hostname, install the public CA on an owner device and test
a fresh Companion administrator login without the remote provider. Record the
hostname, published web port, Docker host identity and active issuer. Keep
administrator credentials separately. Local DNS and the Docker host must work
with Kubernetes and the provider offline.

1. Find the host by MAC address in the router's DHCP leases or run
   `ip -br address` on the Linux host. Reserve the new IP. For the supplied
   Compose deployment, run `docker port talos-companion 8080/tcp` to find the
   host port. Check LAN firewall rules after a subnet change.
2. Point the original LAN name at the new address in local DNS. For a temporary
   browser-only repair, add a line such as `192.168.50.12 companion.home.arpa`
   to the owner device's hosts file using the actual IP and certificate name.
   Open `https://companion.home.arpa:8080/access` with the recorded name and
   port. Sign in directly to Companion. Remove the override once DNS works.
   Companion and Omni need their own working DNS and trust stores.
3. If the local certificate is lost or expired, or no LAN method exists, use
   a trusted local HTTPS reverse proxy independent of the provider. For example,
   on the Docker host with Caddy installed and port 443 free, point a temporary
   LAN name at that host and use this Caddyfile restricted by a LAN firewall.

   ```caddyfile
   repair.home.arpa {
       tls internal
       reverse_proxy 127.0.0.1:8080
   }
   ```

   Substitute the actual published port. Run `caddy run --config ./Caddyfile`,
   install the public root from that Caddy instance's data directory
   (`pki/authorities/local/root.crt`) on the owner device via a trusted channel,
   then open `https://repair.home.arpa/access`. Never bypass certificate warnings
   or send the password over LAN HTTP. An HTTPS issuer also sets a Secure cookie.
   Prepare Local HTTPS again for the permanent LAN name, restore trust and
   verify a fresh login there before retiring the temporary proxy and trust.
4. Open **Network repair and rehearsal**. A different browser origin leaves
   the issuer unchanged. Run **Check saved URLs**. Companion checks its own
   route, installation identity, discovery and signing keys. A provider failure
   can coexist with successful LAN access. Repair provider enrollment or routes
   from the LAN session. Reauthorize lost connectors after archive recovery.
5. Test once after changing the subnet and again with provider access blocked
   on the test network. Keep the cluster offline for the LAN login exercise.
   Reset the checklist between runs. Leave unavailable checks open. Once online,
   sign into Omni in a fresh session, initiate a signed backup from Omni and
   verify a newer snapshot for the intended cluster, then check that the
   expected nodes reconnect in Omni. Record results offline before leaving the
   page. These four confirmations are temporary and owner-reported.

### When the issuer really must move

Preserve the exact origin where possible. Changing a DNS record keeps a hostname
issuer stable. Replacing a literal IP in the issuer, changing scheme, hostname
or port changes the issuer. Keep the previous route and a protected copy of
Omni's configuration. Add and verify the replacement alongside the old address.
Test a fresh Companion login there and confirm HTTPS discovery and trust from
Omni's host. Avoid renaming the active Tailscale device in place.

Only then consent to **Migrate public URL**. Follow **Omni configuration** below
for the existing instance. Repeat all four checks through the replacement before
removing any route or disconnecting a provider. If the switch fails, reverify
and explicitly reactivate the old working URL, restore the matching Omni and
S3 configuration, restart Omni and retest. Keep LAN access throughout.

## Omni configuration

1. **Choose verified Companion access.** Only methods that have passed verification
   are selectable. Companion rechecks the chosen address before using it. A change
   to the canonical issuer requires explicit consent because Omni’s existing
   sign-in configuration must be updated. Activation persists the issuer and updates
   OpenID discovery and token issuance immediately, without restarting Companion.
   Outstanding authorization codes are revoked when the issuer changes.
2. **Find Omni.** Confirm or enter your existing Omni address. The selected method
   uses one Companion address for sign-in and the backup receiver. For a private Omni
   CA, fetch and verify its fingerprint or select the public root PEM file.
3. **Check and configure.** Verify Companion, Omni and S3, save the network, preview
   and download the Omni overlay and S3 resource, and register its callback. Apply
   the files to Omni, restart Omni, test sign-in and make a real backup. Existing
   managed installations can apply their overlay directly.

Companion advertises one canonical OIDC issuer even when it has multiple HTTPS
addresses. Browser access through another configured method does not change it.
Network checks do not claim that a remote Omni server has applied its configuration.
Companion has no host Docker socket or remote Omni administration credentials.
The verified Omni address is independent of the access provider. Existing YAML retains its advertised address unless the owner explicitly previews and approves a migration. Choose the Companion
issuer in the access catalogue. Its scheme, hostname and port also identify the S3 receiver.
Older settings with a separate receiver hostname or port are normalized on read.
If Omni already uses an older S3 resource, download and apply the updated resource
and confirm a new snapshot before retiring any old DNS route.

## Local HTTPS

HTTP bootstrap and HTTPS share Companion’s existing published web port. Provider
relays can continue using the internal HTTP listener. Local S3 uses the same HTTPS
origin, with authenticated streaming access to the omni bucket. There is no
separate S3 container port; update older port mappings when upgrading.

Use a stable LAN hostname or IP that Omni and browser clients can reach. If you
opened Companion through a cloud route, enter its local address in Advanced settings
before preparing local HTTPS. Certificates last one year; run Prepare local HTTPS
again to renew them. Renewal preserves the CA and existing trust installations.
A private CA is not automatically trusted by browsers or a remote Omni host.

Private CA and server keys stay under /data/connections/private. Only the public
CA is downloadable, by a signed-in administrator. Preserve appdata: recovery exports
do not include access/provider state or those certificate keys. After restoring
without appdata, recreate access methods and reinstall any regenerated local CA.

## Provider connections

Cloudflare uses official cloudflared browser authorization, creates a tunnel and
DNS routes for talos-companion.DOMAIN and omni.DOMAIN, and runs the tunnel.
Companion and S3 share talos-companion.DOMAIN. Previously saved S3 hostname aliases
remain usable through the existing connector relay.
Choose **Continue with Cloudflare**, open its sign-in page, select a domain already
managed by Cloudflare and approve it. Return to Companion; it detects the approved
domain, creates the addresses and automatically checks Companion HTTPS before you
save. No token, zone ID or Docker parameter is required. If your authorization cannot
read the domain name, enter that same domain under **Advanced settings** and retry.
Existing authorization is reused. Advanced settings also supports an explicit domain
override; it must belong to the approved Cloudflare zone.
Existing DNS records are not forcibly overwritten. DNS/certificate propagation
may require a recheck. Cloudflare request/upload limits apply to public traffic.

Tailscale authorizes a dedicated userspace device and discovers its .ts.net hostname.
Private HTTPS routes use port 443 for Companion and S3, and 8443 for Omni. Browser devices and
Omni’s host need tailnet access. Funnel and privileged networking are not enabled.

## Remove an address or disconnect a provider

Each saved Cloudflare or Tailscale address offers two separate actions:

- **Remove** forgets only that saved URL. It leaves the provider, remote routes,
  authorization and local credentials running unchanged.
- **Disconnect Cloudflare** or **Disconnect Tailscale** requires confirmation and
  disconnects this installation's entire provider, including its shared Omni and
  backup routes and all saved addresses for that provider.

Cloudflare disconnect stops the managed connector, removes matching managed CNAME
records and its tunnel, then clears local connector credentials. Unrelated DNS
records and account-wide authorization are not revoked. Tailscale disconnect clears
managed HTTPS routes, logs out to expire the device's node key, stops its daemon and
removes the local identity. An expired device record can remain in the Tailscale
admin console; remove that record there if needed. Neither action revokes your
provider account or credentials used by other installations.

Switch the active Companion issuer to another verified provider and open Companion
through another address before disconnecting. Cleanup is unavailable during pending
authorization. Failed or interrupted cleanup preserves saved addresses and remaining
credentials for an explicit retry; some remote changes may already have completed.
Reconnect through the provider sign-in flow after a successful disconnect.

## What live checks prove

| Service | Verification |
| --- | --- |
| Companion access | HTTPS, instance-bound challenge, OpenID discovery and signing keys. |
| Omni | Successful HTTP response/redirect and certificate verification for HTTPS. |
| Backup receiver | Instance identity, then signed read-only access to the omni bucket. |

Cookies are never forwarded to candidate addresses. S3 credentials are used only
after the receiver proves it belongs to this installation. Saving access, choosing
an issuer and saving the network repeat their respective checks on the server.

Checks originate from Companion. A real Omni backup verifies the Omni-to-S3 path.
Talos node routing, SideroLink/WireGuard, machine API and Kubernetes proxy access
are separate from web routes. A Cloudflare HTTP tunnel alone does not supply those
node-network paths.
