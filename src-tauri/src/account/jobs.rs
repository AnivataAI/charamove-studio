use super::{
    Account,
    character::{CharacterRequest as Req, CharacterResult as Out, JobProblem as Fail},
    job_data::{self, Call, Http},
};
use std::time::Duration;
impl Account {
    fn send_job(&self, token: &str, workspace: Option<&str>, http: Http) -> Result<Out, Fail> {
        let url = format!("{}/v1/auth/apps/{}", self.home, http.path);
        let auth = format!("Bearer {token}");
        let timeout = Some(Duration::from_secs(90));
        let mut answer = if http.post {
            let mut req = self
                .agent
                .post(url)
                .config()
                .timeout_global(timeout)
                .timeout_recv_response(timeout)
                .build()
                .header("authorization", auth)
                .header("content-type", http.mime);
            if let Some(id) = workspace { req = req.header("x-anivata-workspace", id); }
            if let Some(key) = http.key {
                req = req.header("idempotency-key", key);
            }
            if http.body.is_empty() {
                req.send_empty()
            } else {
                req.send(http.body.as_slice())
            }
        } else {
            let mut req = self.agent
                .get(url)
                .config()
                .timeout_global(timeout)
                .build()
                .header("authorization", auth);
            if let Some(id) = workspace { req = req.header("x-anivata-workspace", id); }
            req.call()
        }
        .map_err(|_| Fail::Offline)?;
        let bytes = answer
            .body_mut()
            .with_config()
            .limit(128 * 1024)
            .read_to_vec()
            .map_err(|_| Fail::Offline)?;
        job_data::response(answer.status().as_u16(), http.kind, &bytes)
    }

    #[cfg(test)]
    pub fn job(&self, request: Req) -> Result<Out,String> {
        self.workspace_job(request,None)
    }
    pub fn workspace_job(&self, request: Req, workspace: Option<&str>) -> Result<Out, String> {
        if workspace.is_some_and(|id| !job_data::valid_workspace(id)) { return Ok(Out::Problem{code:Fail::Invalid}); }
        self.connected(|token, kept| {
            let response = job_data::prepare(kept.job_access, request, &self.upload).and_then(|call| match call {
                Call::Local(out) => Ok(out),
                Call::Http(http) => self.send_job(token, workspace, http),
                // Only account_import_job has access to the local character library.
                Call::Import(_id) => Err(Fail::Invalid),
            });
            match response {
                Err(Fail::Expired) => Err("account-ended".into()),
                Err(code) => Ok(Out::Problem { code }),
                Ok(data) => Ok(data),
            }
        })
    }
}
