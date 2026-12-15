
import {
  createPrivateKey,
  createPublicKey,
  createHash,
  privateDecrypt,
  constants,
} from 'node:crypto'

const PRIVATE_KEY_PEM = `-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEAsPnoGUOnrpiSqt4XynxA+HRP7S+BSObI6qJ7fQAVSPtRkqso
tWxQYLEYzNEx5ZSHTGypibVsJylvCfuToDTfMul8b/CZjP2Ob0LdpYrNH6l5hvFE
89FU1nZQF15oVLOpUgA7wGiHuEVawrGfey92UE68mOyUVXGweJIVDdxqdMoPvNNU
l86BU02vlBiESxOuox+dWmuVV7vfYZ79Toh/LUK43YvJh+rhv4nKuF7iHjVjBd9s
B6iDjj70HFldzOQ9r8SRI+9NirupPTkF5AKNe6kUhKJ1luB7S27ZkvB3tSTT3P59
3VVJvnzOjaA1z6Cz+4+eRvcysqhrRgFlwI9TEwIDAQABAoIBAEEYiyDP29vCzx/+
dS3LqnI5BjUuJhXUnc6AWX/PCgVAO+8A+gZRgvct7PtZb0sM6P9ZcLrweomlGezI
FrL0/6xQaa8bBr/ve/a8155OgcjFo6fZEw3Dz7ra5fbSiPmu4/b/kvrg+Br1l77J
aun6uUAs1f5B9wW+vbR7tzbT/mxaUeDiBzKpe15GwcvbJtdIVMa2YErtRjc1/5B2
BGVXyvlJv0SIlcIEMsHgnAFOp1ZgQ08aDzvilLq8XVMOahAhP1O2A3X8hKdXPyrx
IVWE9bS9ptTo+eF6eNl+d7htpKGEZHUxinoQpWEBTv+iOoHsVunkEJ3vjLP3lyI/
fY0NQ1ECgYEA3RBXAjgvIys2gfU3keImF8e/TprLge1I2vbWmV2j6rZCg5r/AS0u
pii5CvJ5/T5vfJPNgPBy8B/yRDs+6PJO1GmnlhOkG9JAIPkv0RBZvR0PMBtbp6nT
Y3yo1lwamBVBfY6rc0sLTzosZh2aGoLzrHNMQFMGaauORzBFpY5lU50CgYEAzPHl
u5DI6Xgep1vr8QvCUuEesCOgJg8Yh1UqVoY/SmQh6MYAv1I9bLGwrb3WW/7kqIoD
fj0aQV5buVZI2loMomtU9KY5SFIsPV+JuUpy7/+VE01ZQM5FdY8wiYCQiVZYju9X
Wz5LxMNoz+gT7pwlLCsC4N+R8aoBk404aF1gum8CgYAJ7VTq7Zj4TFV7Soa/T1eE
k9y8a+kdoYk3BASpCHJ29M5R2KEA7YV9wrBklHTz8VzSTFTbKHEQ5W5csAhoL5Fo
qoHzFFi3Qx7MHESQb9qHyolHEMNx6QdsHUn7rlEnaTTyrXh3ifQtD6C0yTmFXUIS
CW9wKApOrnyKJ9nI0HcuZQKBgQCMtoV6e9VGX4AEfpuHvAAnMYQFgeBiYTkBKltQ
XwozhH63uMMomUmtSG87Sz1TmrXadjAhy8gsG6I0pWaN7QgBuFnzQ/HOkwTm+qKw
AsrZt4zeXNwsH7QXHEJCFnCmqw9QzEoZTrNtHJHpNboBuVnYcoueZEJrP8OnUG3r
UjmopwKBgAqB2KYYMUqAOvYcBnEfLDmyZv9BTVNHbR2lKkMYqv5LlvDaBxVfilE0
2riO4p6BaAdvzXjKeRrGNEKoHNBpOSfYCOM16NjL8hIZB1CaV3WbT5oY+jp7Mzd5
7d56RZOE+ERK2uz/7JX9VSsM/LbH9pJibd4e8mikDS9ntciqOH/3
-----END RSA PRIVATE KEY-----`

const EXPECTED_FINGERPRINT =
  '8fb6bad671cfe698393c453357da61b56d757ab8c0f3fb9c87f2849e63131878'

const EXPECTED_AES_KEY =
  'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8='

const ENCRYPTED_AES_KEY =
  'RylpNJmbz+OWGzf7WQ6VOAXTSVRLh7cOoNnSCX/8HedF72l368Q5ZfkyM5oXHDk6Dezn58a3bWCtxvIe3tSP8XX5u71CH0oko89CwxfSh160osBC/b6/qViN8n9QY5pYhpg7e2JmjDB0WNmeUBBxZAa7pXR8Cao5yNG3SmI+32A3YVFBylwIMnw8T+ch4HDYuBfDRFRFELe47pQTqAdTv/B2IszYpRUeLA1pGG6Qoe6IWKJe2NoPF3Qs6uJ/kfB4hBmMW6XJR3y5PCJCpj9PUB9YP7opyqz4y86IVz6XtAacx/CR0J6pN//ityKijT3UW4Fk3uf6Oho5TpE4vRD32g=='

const privateKey = createPrivateKey(PRIVATE_KEY_PEM)
const publicKey = createPublicKey(privateKey)

const publicKeyDer = publicKey.export({
  type: 'spki',
  format: 'der',
})

const actualFingerprint = createHash('sha256')
  .update(publicKeyDer)
  .digest('hex')

const fingerprintPassed =
  actualFingerprint === EXPECTED_FINGERPRINT

console.log(
  'RSA public key fingerprint:',
  fingerprintPassed ? 'PASS' : 'FAIL',
)

if (!fingerprintPassed) {
  console.log('Actual:', actualFingerprint)
  throw new Error('Fingerprint не совпадает с backend-вектором')
}

const decryptedAesKey = privateDecrypt(
  {
    key: privateKey,
    padding: constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256',
    mgf1Hash: 'sha256',
  },
  Buffer.from(ENCRYPTED_AES_KEY, 'base64'),
)

const expectedAesKey = Buffer.from(EXPECTED_AES_KEY, 'base64')

const decryptionPassed = decryptedAesKey.equals(expectedAesKey)

console.log(
  'RSA-OAEP backend vector:',
  decryptionPassed ? 'PASS' : 'FAIL',
)

console.log('Decrypted AES key length:', decryptedAesKey.length)

if (!decryptionPassed) {
  throw new Error('RSA-OAEP не совпадает с backend-вектором')
}
