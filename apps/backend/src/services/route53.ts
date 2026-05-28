import { Route53Client, ChangeResourceRecordSetsCommand } from '@aws-sdk/client-route-53';

const route53 = new Route53Client({ region: process.env.AWS_REGION || 'us-east-1' });
const HOSTED_ZONE_ID = process.env.AWS_HOSTED_ZONE_ID || '';

export async function upsertDnsRecord(subdomain: string, ip: string): Promise<void> {
  if (!HOSTED_ZONE_ID) {
    console.warn('[Route53] AWS_HOSTED_ZONE_ID not configured. Skipping DNS update.');
    return;
  }

  const fqdn = `${subdomain}.mk.aayushchouhan.in.`; // MUST end with dot for Route53

  const command = new ChangeResourceRecordSetsCommand({
    HostedZoneId: HOSTED_ZONE_ID,
    ChangeBatch: {
      Changes: [
        {
          Action: 'UPSERT',
          ResourceRecordSet: {
            Name: fqdn,
            Type: 'A',
            TTL: 60,
            ResourceRecords: [{ Value: ip }]
          }
        }
      ]
    }
  });

  try {
    await route53.send(command);
    console.log(`[Route53] Upserted A record: ${fqdn} -> ${ip}`);
  } catch (error: any) {
    console.error(`[Route53] Failed to upsert DNS for ${fqdn}:`, error.message);
  }
}

export async function checkDomainAvailable(subdomain: string): Promise<boolean> {
  // If we just check our local DB it's much faster, but let's just return true 
  // since the router already checks the local ServerModel first.
  // A real implementation could query Route53 here.
  return true;
}

export async function deleteDnsRecord(subdomain: string, ip: string): Promise<void> {
  if (!HOSTED_ZONE_ID) return;

  const fqdn = `${subdomain}.mk.aayushchouhan.in.`;
  const command = new ChangeResourceRecordSetsCommand({
    HostedZoneId: HOSTED_ZONE_ID,
    ChangeBatch: {
      Changes: [
        {
          Action: 'DELETE',
          ResourceRecordSet: {
            Name: fqdn,
            Type: 'A',
            TTL: 60,
            ResourceRecords: [{ Value: ip }]
          }
        }
      ]
    }
  });

  try {
    await route53.send(command);
    console.log(`[Route53] Deleted A record: ${fqdn}`);
  } catch (error: any) {
    console.error(`[Route53] Failed to delete DNS for ${fqdn}:`, error.message);
  }
}
