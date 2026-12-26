# Datenmodelle des Protokolls v3

Bei der [Reiseausgabe](../flows/03-adding-expense.md) haben Zahler und Beteiligte feste IDs. Der Betrag ist ganzzahlig in der kleinsten Währungseinheit angegeben. Die signierten Vorgänge erhalten die Beziehungen zwischen Personen, Ausgaben und Korrekturen über Geräte hinweg. Verbindliche Schemata und Testdaten stehen in der [Spezifikation](../protocol/v3/README.md).

`GroupServiceV3` prüft die Vereinigung lokaler und empfangener Vorgänge vor dem Speichern. Nur geprüfte signierte Vorgänge sind maßgeblich. `GroupStateV3` wird bei Bedarf berechnet.

```ts
type GroupId = string;
type OperationId = string;
type ParticipantId = string;
type CapabilityId = string;
type PublicKey = string;
type Signature = string;

interface SignedOperation<T extends OperationPayload> {
  protocolVersion: 3;
  signatureSuite: 'ml-dsa-65';
  operationId: OperationId;
  groupId: GroupId;
  parents: OperationId[];
  lamportClock: number;
  createdAt: number;
  actorPublicKey: PublicKey;
  payload: T;
  signature: Signature;
}
```

`operationId` ist der Hash des kanonischen unsignierten Inhalts. `parents` nennt die bekannten Endpunkte des Graphen und erlaubt parallele Zweige.

## Teilnehmer

```ts
interface ParticipantSlot {
  participantId: ParticipantId;
  displayName: string;
  status: 'unclaimed' | 'claimed' | 'disabled';
  claimedRootPublicKey?: PublicKey;
}
```

Salden und Ausgaben beziehen sich immer auf die `ParticipantId`. Ein Schlüsselwechsel ändert diese Zuordnung nicht.

## Berechtigungen zur Platzübernahme

```ts
interface ClaimCapability {
  capabilityId: CapabilityId;
  scope: 'targeted' | 'any-unclaimed-slot-reusable';
  participantId?: ParticipantId;
  displayExpiresAt?: number;
  secretCommitment: string;
  proofPublicKey: string;
  status: 'active' | 'consumed' | 'revoked';
}
```

Persönliche und wiederverwendbare Einladungen enthalten einen unabhängigen Signatur-Seed im verschlüsselten Link. Die signierte Ausstellung bindet diesen Seed und enthält den zugehörigen öffentlichen ML-DSA-65-Schlüssel. Jede Identität signiert einen Nachweis für genau diese Ausstellung, Gruppe, diesen Platz und diese Identität. Ein gültiger Nachweis ermöglicht den sofortigen Beitritt. Wiederverwendbare Links bleiben bis zum Widerruf oder einem signierten Schlüsselwechsel aktiv. `displayExpiresAt` ist ein Hinweis.

## Ausgaben

```ts
interface ExpenseData {
  description: string;
  amountMinorUnits: number;
  currency: string;
  paidBy: ParticipantId;
  splits: Record<ParticipantId, number>;
  category?: string;
  expenseDate?: string;
  importedPayment?: true;
}
```

Beträge sind positive, exakt darstellbare Ganzzahlen. Die Anteile sind nicht negativ und ergeben exakt den Betrag.

## Vorgänge

| Vorgang | Zweck |
|---|---|
| `GroupCreated` | Gruppendaten und ersten Platz anlegen |
| `ParticipantSlotCreated` | Freien Platz hinzufügen |
| `ParticipantSlotRenamed` | Anzeigenamen ändern |
| `ClaimCapabilityIssued` | Persönliche oder offene Einladung ausstellen |
| `ClaimCapabilityRevoked` | Aktive Einladung widerrufen |
| `ParticipantSlotClaimed` | Platz mit gebundenem Nachweis anfragen |
| `ParticipantSlotRestored` | Gruppenleitung öffnet einen deaktivierten Platz ohne bisherige Identität |
| `ParticipantSlotReset` | Platz nachvollziehbar zur Neuzuweisung freigeben |
| `ParticipantSlotDisabled` | Künftige Teilnahme unter Erhalt des Verlaufs sperren |
| `ExpenseCreated` | Ausgabe anlegen |
| `ExpenseCorrected` | Wirksame Ausgabendaten ersetzen |
| `ExpenseVoided` | Ausgabe als aufgehoben markieren |
| `SettlementVoided` | Aktives Gerät der ursprünglich zahlenden Identität storniert einen eigenen Eintrag |
| `SettlementCreated` | Ausgleichszahlung erfassen |
| `DeviceAuthorized` | Geräteschlüssel zulassen |
| `DeviceRevoked` | Geräteschlüssel widerrufen |
| `GroupKeyDistribution` | Neu verschlüsselte Zugangsdaten pro berechtigtem Gerät |
| `GroupKeyRotated` | Signierter Wechsel der Schlüsselepoche |
| `SettlementDisputed` | Empfänger widerspricht einer Zahlung |

## Abgeleiteter Zustand

Die Projektion lässt sich jederzeit neu berechnen. Sie umfasst Gruppendaten, Plätze, Einladungen, Geräte, wirksame Ausgaben, Zahlungen, Salden je Währung und die aktuellen Endpunkte des gerichteten azyklischen Graphen. Ein Zurücksetzen macht frühere Einladungen für diesen Platz ungültig. Widerrufene Geräteschlüssel bleiben gesperrt. Die [kryptografischen Verfahren](03-crypto-flows.md) schützen die zugrunde liegenden Vorgänge.
