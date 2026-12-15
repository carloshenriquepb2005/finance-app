# Troubleshooting

- **Prisma cannot connect:** use the direct URL for migrations, allow the network source, encode special password characters, and confirm SSL requirements.
- **Android cannot reach localhost:** use the workstation LAN address or emulator host alias and update `EXPO_PUBLIC_API_URL` plus backend CORS.
- **Auth returns 401:** verify issuer/project URL, token expiry, device clock, and that the API received `Authorization: Bearer …`.
- **EAS native module missing:** create a development build; Expo Go cannot load every billing/biometric native module.
- **Node engine warning:** upgrade to Node 24 LTS. Node 22.12+ is supported by the pinned Prisma 7 line.
