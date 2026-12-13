# Lux Unblocker Firestore Security Specification

## 1. Data Invariants
1. **SiteConfig (`/siteConfig/global`)**: Only verified operators (`isAdmin()`) may create or update the global site policy. Every string field is strictly bounded in length and `updatedAt` must equal `request.time`.
2. **ProxyNode (`/proxyNodes/{nodeId}`)**: Only verified operators (`isAdmin()`) may create, update, or delete cloud proxy endpoints. URLs must strictly match `^(https?|wss?)://.+` (max 400 chars) and `createdBy` / `createdAt` are immutable after creation.
3. **ChatMessage (`/chatMessages/{messageId}`)**: Only signed-in users may post messages, `authorUid` must equal `request.auth.uid`, `text` is 1..400 chars, `handle` is 1..24 chars, `createdAt == request.time`, non-admins cannot assign `role: "operator"`, and messages are rejected when `siteConfig/global.chatLocked == true` (unless posted by an admin).
4. **AdminOperator (`/admins/{uid}`)**: Users cannot self-assign admin status; only existing verified admins may add or remove entries in `/admins/{uid}`.
5. **UserDirectory (`/userDirectory/{uid}`)**: Signed-in users may read public handles (no PII stored) and may only create/update their own document (`uid == request.auth.uid`) with `updatedAt == request.time`.
6. **DmThread (`/dmThreads/{threadId}`) & DmMessage (`/dmThreads/{threadId}/messages/{messageId}`)**: Only signed-in users listed in the thread's 2-element `participants` array may read, list, create, or send messages; `senderUid` must equal `request.auth.uid` and `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/siteConfig/global` (`{ lockdownEnabled: true }`).
2. Non-admin verified user updating `/siteConfig/global` (`{ appsEnabled: false }`).
3. Unverified email user (`email_verified: false`) spoofing admin email on `/siteConfig/global`.
4. Admin writing a shadow field (`{ ...validSiteConfig, shadowFlag: true }`) to `/siteConfig/global`.
5. Admin writing an unbounded `pinnedGameIds` array (>100 elements) to `/siteConfig/global`.
6. Non-admin creating a proxy node in `/proxyNodes/node1`.
7. Admin creating a proxy node with `javascript:alert(1)` URL in `/proxyNodes/bad`.
8. Unauthenticated user creating a message in `/chatMessages/m1`.
9. Authenticated user spoofing `authorUid: "someone-else"` in `/chatMessages/m2`.
10. Non-admin user setting `role: "operator"` in `/chatMessages/m3`.
11. Authenticated user backdating `createdAt` instead of `request.time` in `/chatMessages/m4`.
12. Non-admin user creating `/admins/self` to escalate privileges.
13. Signed-in user reading or posting to a DM thread `/dmThreads/other1_other2/messages/m1` where they are not in `participants`.
14. Signed-in user overwriting someone else's `/userDirectory/{otherUid}` handle.
