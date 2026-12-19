//! Test fixture for a trusted Astrok build. Only loopback static reads, no room API.
use serde::Deserialize;
use std::collections::BTreeMap;
use std::fs;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::time::Duration;

#[derive(Deserialize)]
struct Manifest {
    format: String,
    version: u32,
    base: String,
    files: Vec<Asset>,
}
#[derive(Deserialize)]
struct Asset {
    path: String,
    routes: Vec<String>,
    mime: String,
    bytes: usize,
    scripts: Vec<String>,
}

struct Response {
    mime: String,
    body: Vec<u8>,
    policy: String,
}

type Routes = BTreeMap<String, std::rc::Rc<Response>>;

fn invalid() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, "invalid static deployment")
}

fn load(directory: &Path) -> io::Result<Routes> {
    let root = directory.canonicalize()?;
    let manifest: Manifest =
        serde_json::from_slice(&fs::read(root.join("astrok-deployment.json"))?)?;
    if manifest.format != "astrok-deployment" || manifest.version != 1 {
        return Err(invalid());
    }
    let mut routes = Routes::new();
    for file in manifest.files {
        let path = root.join(&file.path);
        if file
            .path
            .split('/')
            .any(|p| p.starts_with('.') || p.is_empty())
            || file.path.contains('\\')
            || !path.starts_with(&root)
            || path.canonicalize()? != path
            || file.mime.contains(['\r', '\n'])
        {
            return Err(invalid());
        }
        let body = fs::read(path)?;
        if file.bytes != body.len() {
            return Err(invalid());
        }
        let mut policy = String::from("script-src 'self'");
        if file.path.starts_with("_astro/solo.worker-") && file.path.ends_with(".js") {
            policy.push_str(" 'wasm-unsafe-eval'");
        }
        for script in file.scripts {
            if !script.starts_with("sha256-") || script.contains(['\r', '\n', '\'', ';', ' ']) {
                return Err(invalid());
            }
            policy.push_str(&format!(" '{script}'"));
        }
        let response = std::rc::Rc::new(Response {
            mime: file.mime,
            body,
            policy,
        });
        for url in file.routes {
            if url == "/api"
                || url.starts_with("/api/")
                || !url.starts_with(manifest.base.trim_end_matches('/'))
                || routes.insert(url, response.clone()).is_some()
            {
                return Err(invalid());
            }
        }
    }
    Ok(routes)
}

fn serve(mut stream: TcpStream, routes: &Routes) -> io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(3)))?;
    stream.set_write_timeout(Some(Duration::from_secs(3)))?;
    let mut input = BufReader::new((&stream).take(16_384));
    let mut first = String::new();
    input.read_line(&mut first)?;
    let mut header = String::new();
    while input.read_line(&mut header)? > 0 {
        if header == "\r\n" {
            break;
        }
        header.clear();
    }
    let route = first
        .strip_prefix("GET ")
        .and_then(|line| line.split_whitespace().next())
        .and_then(|uri| uri.split('?').next())
        .and_then(|url| routes.get(url));
    if let Some(asset) = route {
        write!(
            stream,
            "HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Type: {}\r\nContent-Length: {}\r\nContent-Security-Policy: {}\r\n\r\n",
            asset.mime,
            asset.body.len(),
            asset.policy
        )?;
        stream.write_all(&asset.body)
    } else {
        stream
            .write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n")
    }
}

fn main() -> io::Result<()> {
    let dir = std::env::args_os().nth(1).ok_or_else(invalid)?;
    let routes = load(Path::new(&dir))?;
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    println!("http://{}", listener.local_addr()?);
    for stream in listener.incoming() {
        if let Err(error) = serve(stream?, &routes) {
            eprintln!("{error}");
        }
    }
    Ok(())
}
