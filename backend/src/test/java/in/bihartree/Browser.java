package in.bihartree;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import jakarta.servlet.http.Cookie;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Keeps cookies and sends the CSRF header, as a real browser with our frontend does. */
public class Browser {

	private final MockMvc mvc;
	private final Map<String, Cookie> cookies = new LinkedHashMap<>();

	public Browser(MockMvc mvc) throws Exception {
		this.mvc = mvc;
		visit("/api/auth/csrf");
	}

	public MockHttpServletResponse visit(String path) throws Exception {
		return send(get(path));
	}

	public MockHttpServletResponse submit(String path, Object body) throws Exception {
		return submit(HttpMethod.POST, path, body);
	}

	public MockHttpServletResponse submit(HttpMethod method, String path, Object body) throws Exception {
		MockHttpServletRequestBuilder request = request(method, path).contentType(MediaType.APPLICATION_JSON)
				.content(JsonMapper.shared().writeValueAsString(body));
		if (cookies.containsKey("XSRF-TOKEN")) {
			request.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN").getValue());
		}
		return send(request);
	}

	/** Sends a file and its details, as the photo form does. */
	public MockHttpServletResponse upload(String path, byte[] file, Object details) throws Exception {
		MockMultipartHttpServletRequestBuilder request = multipart(path)
				.file(new MockMultipartFile("file", "photo.jpg", "image/jpeg", file))
				.file(new MockMultipartFile("details", "", "application/json", JsonMapper.shared().writeValueAsBytes(details)));
		if (cookies.containsKey("XSRF-TOKEN")) {
			request.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN").getValue());
		}
		return send(request);
	}

	public Cookie cookie(String name) {
		return cookies.get(name);
	}

	public void setCookie(Cookie cookie) {
		cookies.put(cookie.getName(), cookie);
	}

	private MockHttpServletResponse send(AbstractMockHttpServletRequestBuilder<?> request) throws Exception {
		if (!cookies.isEmpty()) {
			request.cookie(cookies.values().toArray(Cookie[]::new));
		}
		MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
		for (Cookie cookie : response.getCookies()) {
			if (cookie.getMaxAge() == 0) {
				cookies.remove(cookie.getName());
			} else {
				cookies.put(cookie.getName(), cookie);
			}
		}
		return response;
	}
}
