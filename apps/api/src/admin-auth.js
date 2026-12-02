const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

export function isAdminWallet(walletAddress, configuredAddress = process.env.ADMIN_WALLET_ADDRESS) {
  if (typeof walletAddress !== "string" || !ADDRESS_PATTERN.test(walletAddress)) return false;
  if (typeof configuredAddress !== "string" || !ADDRESS_PATTERN.test(configuredAddress)) return false;
  return walletAddress.toLowerCase() === configuredAddress.toLowerCase();
}
