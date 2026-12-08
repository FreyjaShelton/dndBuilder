// Sends a bug report to the Worker, which emails it. Throws with a message fit to show the user.
export async function sendReport(report) {
	let res;
	let data;
	try {
		res = await fetch('/api/contact', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XmlHttpRequest' },
			body: JSON.stringify(report),
		});
		// Not JSON means something else answered, e.g. a login page in front of the site.
		data = await res.json();
	} catch (e) {
		throw new Error("Couldn't reach the server. Check your connection, or reload the page.");
	}
	if (!res.ok) throw new Error(data.error || `The message couldn't be sent (error ${res.status}).`);
}
