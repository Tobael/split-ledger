# Kryptografische Agilität und Schlüsselwechsel

Protokoll v3 verwendet ML-DSA-65 für Signaturen, ML-KEM-768 für unabhängige Geräteschlüssel zum Schlüsselaustausch, SHA-256 für Vorgangs-IDs und AES-256-GCM für verschlüsselte Daten. Die [Spezifikation](../protocol/v3/README.md) definiert die authentifizierten Formate.

Jedes Gerät besitzt getrennte Signatur- und KEM-Schlüssel. Die Stammidentität bestätigt die Autorisierung und das Gerät signiert einen Besitznachweis. Ein Identitätsimport registriert ein neues Gerät. Beim Ausschluss eines Mitglieds gilt sofort die signierte kausale Grenze für Schreibrechte. Das zuständige Creator-Gerät verteilt neue Gruppenschlüssel und Relay-Zugänge, sobald alle verbleibenden Mitglieder ein autorisiertes Gerät besitzen. Der signierte Wechsel verbindet die Epochen. Ein ausreichend vollständiges Mitglied kann Übergänge nach einem Relay-Verlust erneut veröffentlichen.

## Offene Arbeiten

Stabile Identitäts-IDs, authentifizierter Wechsel von Stammschlüsseln und die Rotation privater Verzeichnisschlüssel bleiben geplante Weiterentwicklungen. Ein widerrufenes Gerät kann bereits über den Stammschlüssel verfügen. Frühere verschlüsselte Daten bleiben mit ihrem Epochenschlüssel lesbar. Ein Relay kann verschlüsselte Daten verzögern, weglassen, wiederholen oder umordnen. Die externe kryptografische und Protokollprüfung steht aus.

Geräteübertragung und verschlüsselte Identitätssicherungen bleiben unterstützt.
