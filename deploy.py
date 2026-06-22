#!/usr/bin/env python3
"""Deploy Saturday Chatbot frontend to Cloudflare Pages via API."""
import os, sys, json, requests

def main():
    account_id = "89f7e2d36d8ec57f55770ee400685f53"
    api_token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    project_name = "saturday-chatbot"
    build_dir = "frontend/dist"

    # Try Global API Key if token not set
    if not api_token:
        try:
            with open(os.path.expanduser("~/.cloudflare_global_key")) as f:
                api_key = f.read().strip()
            with open(os.path.expanduser("~/.cloudflare_email")) as f:
                email = f.read().strip()
            headers = {"X-Auth-Email": email, "X-Auth-Key": api_key}
            auth_mode = "global"
        except:
            print("ERROR: No Cloudflare credentials found")
            sys.exit(1)
    else:
        headers = {"Authorization": f"Bearer {api_token}"}
        auth_mode = "token"

    # Create project if needed
    resp = requests.get(
        f"https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects/{project_name}",
        headers=headers,
    )
    if resp.status_code == 404:
        print(f"Creating project {project_name}...")
        resp = requests.post(
            f"https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects",
            headers={**headers, "Content-Type": "application/json"},
            json={"name": project_name, "production_branch": "main"},
        )
        if not resp.json().get("success"):
            print(f"ERROR: {resp.text}")
            sys.exit(1)
        print("Project created")

    # Collect files
    files = []
    for root, dirs, filenames in os.walk(build_dir):
        for fn in filenames:
            fp = os.path.join(root, fn)
            rp = os.path.relpath(fp, build_dir)
            files.append((rp, fp))

    print(f"Uploading {len(files)} files...")

    # Upload
    multipart = {}
    for rp, fp in files:
        with open(fp, "rb") as f:
            multipart[rp] = (rp, f.read())

    upload_url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects/{project_name}/upload"
    resp = requests.post(upload_url, headers=headers, files=multipart)

    if resp.status_code == 200 and resp.json().get("success"):
        print(f"✅ Deployed to https://{project_name}.pages.dev")
    else:
        print(f"Upload response: {resp.status_code} {resp.text[:500]}")
        sys.exit(1)

if __name__ == "__main__":
    main()
