import sample from './cabin.json';

// Recorded with issueEncryptedInviteCommandV3 and createRecordCipher on a synthetic
// ML-DSA-65 group. Only public framing data and the encrypted expense are retained.
const {groupId, operationId, encryptedOperation, inviteBytes, inviteNonce, inviteTag, canonicalBytes} = sample;
const hex = Array.from(atob(encryptedOperation), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
const nonce = hex.slice(2, 26);
const tag = hex.slice(-32);
export const ciphertext = hex.slice(26, -32);
const size = ciphertext.length / 2;
const info = 'fair-money:v3:relay-cipher:1:aes-256-gcm';
const aad = `fair-money:v3:relay-cipher:1:${groupId}:${operationId}`;

export function encryptionTrace(de) {
  const t = (en, german) => de ? german : en;
  const secret = t('Group secret', 'Gruppengeheimnis');
  const key = t('Group key', 'Gruppenschlüssel');
  const cipher = t('Ciphertext', 'Geheimtext');
  const masked = t('32 B · hidden', '32 B · verborgen');
  const ok = t('Verified', 'Geprüft');
  // Multiple technical steps can belong to the same scene in the short version.
  return [
    ['group', 'device', t('Authorize a phone', 'Handy autorisieren'),
      t('Mia creates root and device signing keys and an independent device key-agreement credential locally. Her identity and phone sign the device authorization. The private keys stay on her device.',
        'Mia erzeugt Identitäts- und Gerätesignaturschlüssel sowie einen unabhängigen Geräteschlüssel zum Schlüsselaustausch. Identität und Gerät signieren die Autorisierung. Die privaten Schlüssel bleiben auf dem Gerät.'),
      'Mia', [['ML-DSA-65', t('Root + device', 'Identität + Gerät')], [t('Public key', 'Öffentlicher Schlüssel'), '1952 B'], [t('Signature', 'Signatur'), '3309 B · ML-DSA-65']]],

    ['group', 'access', t('Separate access from encryption', 'Zugang und Verschlüsselung trennen'),
      t('Mia generates two independent random values. Only the access token goes to the relay. The group ID is public and serves as a salt later.',
        'Mias Handy erzeugt zwei unabhängige Zufallswerte. Nur das Zugangstoken geht ans Relay. Die Gruppen-ID ist öffentlich und dient später als Salt.'),
      'Mia', [[secret, masked], ['Relay token', masked], ['Group ID', groupId]]],

    ['invite', 'issue', t('Bind the invitation to Sam’s place', 'Einladung an Sams Platz binden'),
      t('Mia signs the target slot, a capability public key and a hash of its signing seed. The encrypted group history carries this signed issue. The invitation includes its ID and the secret itself.',
        'Mia signiert den Zielplatz, den öffentlichen Einladungsschlüssel und den Hash seines Signatur-Seeds. Der signierte Eintrag kommt in den verschlüsselten Verlauf. Die Einladung enthält seine ID und das Geheimnis selbst.'),
      'Mia', [['Claim secret', masked], ['SHA-256', '32 B · commitment'], ['ClaimCapabilityIssued', 'Sam · ML-DSA-65']]],

    ['invite', 'pack', t('Pack the invitation', 'Einladung verpacken'),
      t('The app encodes a 12-field CBOR array with access data, scope and claim material. A separate random invitation key encrypts it. The authenticated context (AAD) pins this format.',
        'Die App kodiert Zugang, Geltungsbereich und Beitrittsdaten in zwölf CBOR-Feldern. Ein eigener zufälliger Einladungsschlüssel verschlüsselt sie. Die authentifizierten Zusatzdaten (AAD) binden das Format.'),
      'Mia', [['CBOR', inviteBytes + ' B'], ['AES-256-GCM', masked], ['AAD', 'fair-money:invite:9:aes-256-gcm:cbor']]],

    ['invite', 'link', t('Build the private link', 'Privaten Link zusammensetzen'),
      t('The path contains a version prefix and unpadded Base64url of nonce, ciphertext and tag. Only the fragment holds the key. Sam checks the tag before decoding CBOR. The link shown is a placeholder.',
        'Im Pfad stehen die Version und die Base64url-Kodierung von Nonce, Geheimtext und Tag ohne Füllzeichen. Nur das Fragment enthält den Schlüssel. Sam prüft den Tag vor dem Lesen der CBOR-Daten. Der Link ist ein Platzhalter.'),
      'Mia + Sam', [['Nonce · 12 B', inviteNonce], ['Tag · 16 B', inviteTag], ['HTTPS', '/invite/9.…#key=…']]],

    ['join', 'claim', t('Verify the claim', 'Platzübernahme prüfen'),
      t('Sam decrypts the history with the group key derived as shown below. The app checks the signed issue ID, scope, slot and commitment. Sam proves possession of the capability seed, signs the claim with the root key and sends it encrypted. The valid claim gives Sam the slot immediately.',
        'Sam entschlüsselt den Verlauf mit dem unten erklärten Gruppenschlüssel. Die App prüft ID, Geltungsbereich, Platz und Hash des signierten Eintrags. Sam belegt den Besitz des Einladungs-Seeds, signiert die Übernahme und sendet sie verschlüsselt. Der gültige Nachweis weist Sam den Platz sofort zu.'),
      'Sam', [['ClaimCapabilityIssued', ok], ['SHA-256(claimSecret)', 'commitment ✓'], ['ParticipantSlotClaimed', 'ML-DSA-65 + AES-256-GCM']]],

    ['offline', 'record', t('Give the expense a stable ID', 'Eine feste ID für die Ausgabe'),
      t('Mia encodes the unsigned expense as canonical UTF-8 JSON, including the signing suite, public key, group, parents, clocks, payer and shares. Its SHA-256 digest identifies the entry.',
        'Mia kodiert die unsignierte Ausgabe als kanonisches UTF-8-JSON. Dazu gehören Signaturverfahren, öffentlicher Schlüssel, Gruppe, Vorgänger, Zeitangaben, zahlende Person und Anteile. SHA-256 ergibt die ID.'),
      'Mia', [['ExpenseCreated', '12000 ct · 3 × 4000 ct'], ['RFC 8785', canonicalBytes + ' B'], ['SHA-256', operationId]]],

    ['offline', 'sign', t('Sign before encrypting', 'Vor dem Verschlüsseln signieren'),
      t('The device signs the UTF-8 prefix followed by the canonical bytes. The app adds the ID and encoded signature, saves the entry locally and prepares the signed JSON for sync.',
        'Das Gerät signiert das UTF-8-Präfix samt den folgenden kanonischen Bytes. Die App ergänzt ID und kodierte Signatur, speichert den Eintrag lokal und bereitet das signierte JSON zum Abgleich vor.'),
      'Mia', [['Prefix', 'fair-money:v3:operation:ml-dsa-65:'], ['ML-DSA-65', '3309 B'], ['JSON · UTF-8', size + ' B']]],

    ['encrypt', 'extract', t('Extract a pseudorandom key', 'Zwischenschlüssel ableiten'),
      t('HKDF-Extract uses the UTF-8 group UUID as the HMAC key and the decoded group secret as input. Each member can calculate the same pseudorandom key (PRK) locally.',
        'HKDF-Extract nutzt die Gruppen-UUID in UTF-8 als HMAC-Schlüssel und das dekodierte Gruppengeheimnis als Eingabe. Jedes Mitglied kann denselben Zwischenschlüssel (PRK) lokal berechnen.'),
      'Mia + Sam', [['Salt', groupId], [secret, masked], ['PRK', 'HMAC-SHA-256(salt, secret)']]],

    ['encrypt', 'expand', t('Expand to the AES key', 'AES-Schlüssel erzeugen'),
      t('HKDF-Expand binds the key to its purpose. One SHA-256 output block supplies all 32 bytes. The counter is a single byte appended to the UTF-8 label.',
        'HKDF-Expand bindet den Schlüssel an seinen Zweck. Ein SHA-256-Ausgabeblock liefert alle 32 Byte. Der Zähler ist ein einzelnes Byte nach der UTF-8-Kennung.'),
      'Mia + Sam', [['Info', info], ['HKDF-Expand', 'HMAC-SHA-256(PRK, info ‖ 0x01)'], [key, masked]]],

    ['encrypt', 'nonce', t('Choose a fresh nonce', 'Frische Nonce wählen'),
      t('For each encryption the app draws a random 96-bit nonce. With this length GCM appends the 32-bit value one to form the initial counter J₀. The first data block uses the next counter.',
        'Die App zieht bei jeder Verschlüsselung eine zufällige 96-Bit-Nonce. Bei dieser Länge hängt GCM den 32-Bit-Wert eins für den Startzähler J₀ an. Der erste Datenblock nutzt den nächsten Zähler.'),
      'Mia', [['Nonce · 12 B', nonce], ['J₀', nonce + '00000001'], ['inc32(J₀)', nonce + '00000002']]],

    ['encrypt', 'context', t('Bind the public context', 'Öffentliche Angaben binden'),
      t('The additional authenticated data identify the exact envelope version, group and record. Both devices reconstruct the same UTF-8 string. A change to any of these fields invalidates the tag.',
        'Die authentifizierten Zusatzdaten binden Formatversion, Gruppe und Eintrag. Beide Geräte bilden dieselbe UTF-8-Zeichenfolge. Ändert sich einer dieser Werte, passt der Tag nicht mehr.'),
      'Mia + Sam', [['Group ID', groupId], ['Operation ID', operationId], ['AAD · ' + aad.length + ' B', aad]]],

    ['encrypt', 'cipher', t('Encrypt the signed bytes', 'Signierte Bytes verschlüsseln'),
      t('AES-256 encrypts successive counter blocks. GCM combines that stream with the signed JSON by bitwise XOR. The last partial block uses only as many bytes as needed. Ciphertext has the same length as the input.',
        'AES-256 verschlüsselt aufeinanderfolgende Zählerblöcke. GCM verknüpft diesen Datenstrom per bitweisem XOR mit dem signierten JSON. Der letzte Block nutzt nur die nötigen Bytes. Der Geheimtext ist genauso lang wie die Eingabe.'),
      'Mia', [['UTF-8', `${Math.floor(size / 16)} × 16 B + ${size % 16} B`], ['GCTR', 'Pᵢ XOR AES(K, counterᵢ)'], [cipher + ' · ' + size + ' B', ciphertext.slice(0, 32) + '…']]],

    ['encrypt', 'tag', t('Authenticate the result', 'Echtheit absichern'),
      t('GCM derives H by encrypting a zero block. GHASH combines the separately zero-padded AAD and ciphertext followed by their two 64-bit bit lengths. XOR with AES of J₀ yields the 128-bit tag.',
        'GCM verschlüsselt einen Nullblock für H. GHASH verarbeitet AAD und Geheimtext, jeweils mit Nullen aufgefüllt, gefolgt von beiden Bitlängen als 64-Bit-Werte. XOR mit dem verschlüsselten J₀ ergibt den 128-Bit-Tag.'),
      'Mia', [['H', 'AES(K, 0¹²⁸)'], ['GHASH', `AAD · ${aad.length * 8} bit + C · ${size * 8} bit`], ['Tag · 16 B', tag]]],

    ['encrypt', 'envelope', t('Assemble the envelope', 'Hülle zusammensetzen'),
      t('The app concatenates these fields in byte order. The version is independent of the protocol number. The authentication tag occupies the last 16 bytes.',
        'Die App fügt die Felder in dieser Reihenfolge zusammen. Die Formatversion ist unabhängig von der Protokollnummer. Die letzten 16 Byte enthalten den Tag.'),
      'Mia', [['0 · Version', '0x01'], ['1–12 · Nonce', nonce], [`13–${12 + size} · ` + cipher, size + ' B'], [`${13 + size}–${28 + size} · Tag`, tag]]],

    ['publish', 'upload', t('Publish the encrypted entry', 'Verschlüsselten Eintrag senden'),
      t('Base64 represents the binary envelope as text. The relay receives it over a secure WebSocket with the group ID, access token and record ID. The same ID can arrive with fresh ciphertext.',
        'Base64 stellt die binäre Hülle als Text dar. Das Relay empfängt sie per sicherem WebSocket mit Gruppen-ID, Zugangstoken und Eintrags-ID. Dieselbe ID kann mit neuem Geheimtext eintreffen.'),
      'Relay', [['Operation ID', operationId], ['Base64', `${size + 29} B → ${encryptedOperation.length} B`], ['encryptedOperation', encryptedOperation.slice(0, 48) + '…']]],

    ['verify', 'reject', t('Fail closed on modification', 'Manipulation erkennen'),
      t('Sam decodes Base64 and checks the version against saved group access. In this test, flipping one bit of the first ciphertext byte makes authentication fail. No expense is accepted and no older cipher is tried.',
        'Sam dekodiert Base64 und prüft die Version gegen den gespeicherten Gruppenzugang. Im Test haben wir ein Bit des ersten Geheimtextbytes geändert. Die Prüfung scheitert. Die App übernimmt keine Ausgabe und probiert kein älteres Verfahren.'),
      'Sam', [['Version', '0x01 ✓'], ['Byte 13', `0x${ciphertext.slice(0, 2)} → 0x${(parseInt(ciphertext.slice(0, 2), 16) ^ 1).toString(16).padStart(2, '0')}`], ['AES-256-GCM', t('Rejected · invalid tag', 'Abgelehnt · falscher Tag')]]],

    ['verify', 'open', t('Open the original copy', 'Unveränderte Kopie öffnen'),
      t('With the original envelope, group key and reconstructed AAD, GCM verifies the tag and returns the signed bytes. Sam checks the JSON schema and recomputes the ID, comparing it with both the signed entry and the relay ID.',
        'Mit der ursprünglichen Hülle, dem Gruppenschlüssel und den rekonstruierten AAD prüft GCM den Tag und gibt die signierten Bytes frei. Sam prüft das JSON-Schema und vergleicht die neu berechnete ID mit der ID im Eintrag und beim Relay.'),
      'Sam', [['Tag', tag + ' ✓'], ['JSON · UTF-8', size + ' B'], ['SHA-256', operationId + ' ✓']]],

    ['verify', 'validate', t('Verify authorship and permission', 'Signatur und Berechtigung prüfen'),
      t('Sam verifies the signature over the prefix and canonical bytes, checks parents and logical clock, then validates device authority and expense rules. Missing parents require a member with that history to reconnect.',
        'Sam prüft die Signatur über Präfix und kanonische Bytes, die Vorgänger, die logische Uhr, die Geräteberechtigung und die Ausgabenregeln. Fehlen Vorgänger, muss ein Mitglied mit diesem Verlauf online kommen.'),
      'Sam', [['ML-DSA-65', ok], ['DeviceAuthorized', ok], ['ExpenseCreated', t('Cabin · €120', 'Hütte · 120 €')]]],

    ['split', 'balance', t('Merge both offline entries', 'Beide Offline-Einträge zusammenführen'),
      t('Each device counts distinct valid operations once, regardless of arrival order. Both expenses include Jo. When Jo joins and verifies the same history, all three devices show the same balance.',
        'Jedes Gerät zählt jeden gültigen Eintrag unabhängig von der Reihenfolge genau einmal. Beide Ausgaben schließen Jo ein. Sobald Jo beitritt und denselben Verlauf prüft, zeigen alle drei Geräte denselben Saldo.'),
      'Mia + Sam + Jo', [[t('Total', 'Gesamt'), '120 € + 60 € = 180 €'], [t('Share', 'Anteil'), '180 € ÷ 3 = 60 €'], [t('Jo owes Mia', 'Jo schuldet Mia'), '60 €']]],
  ].map(([scene, action, title, caption, location, fields]) => ({
    scene, action, title, caption, location, fields,
  }));
}
