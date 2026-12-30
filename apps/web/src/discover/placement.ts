import type { Match } from "./Match";

type Role = { title: string; location: string; checks?: Match["checks"] };
export function indiaLocation(location: string) {
  return /\b(?:india|bharat|bengaluru|bangalore|gurugram|gurgaon|mumbai|pune|delhi|noida|hyderabad|chennai|kolkata|ahmedabad|jaipur|indore|nagpur|lucknow|coimbatore|kochi|thiruvananthapuram|bhubaneswar|chandigarh|vadodara|surat|mysuru|mysore|navi mumbai|thane|nashik|solapur|aurangabad|goa|gujarat|maharashtra|karnataka|kerala|telangana|haryana|tamil nadu|uttar pradesh|andhra pradesh|rajasthan|madhya pradesh|west bengal)\b/i.test(
    location,
  );
}
export function careerStage(job: Role) {
  const title = job.title;
  if (/\b(?:interns?|internship|apprentice|apprenticeship)\b/i.test(title))
    return "Internship";
  if (
    /\b(?:senior|sr|lead|staff|principal|manager|director|head|ii|iii|iv)\b/i.test(
      title,
    )
  )
    return "";
  if (
    /\b(?:freshers?|trainee|entry[- ]level|new grad(?:uate)?s?|graduate engineer|campus hire|junior|jr|early careers?|sde[- ]?(?:1|i)|engineer i)\b/i.test(
      title,
    )
  )
    return "Fresher";
  const exp = job.checks?.find((c) => c.field === "experience");
  return exp &&
    Array.isArray(exp.value) &&
    exp.value[0] === 0 &&
    exp.value[1] <= 2
    ? "Fresher"
    : "";
}
export function checkStatus(job: Role) {
  const checks = job.checks ?? [];
  if (checks.some((c) => c.result === "Conflict")) return "Conflict";
  if (!checks.length || checks.some((c) => c.result !== "Meets"))
    return "Needs review";
  return "Detected checks met";
}
