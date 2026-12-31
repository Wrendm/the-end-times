import { useState, useContext, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { createPost } from "../../../api/postApi";
import { AuthContext } from "../../../context/authcontext";
import useAxiosFetch from "../../../hooks/useAxiosFetch";
import type { CategoryType } from "../../../types/index";

const CREATE_POST_DRAFT_KEY = "createPostDraft";

const emptyForm = {
    title: "",
    postCategory: "",
    postContent: "",
    videoSrc: "",
    published: false,
};

// Preserve post draft in session storage to survive opening the external file picker on mobile
function loadDraft(): typeof emptyForm {
    try {
        const saved = sessionStorage.getItem(CREATE_POST_DRAFT_KEY);
        return saved ? { ...emptyForm, ...JSON.parse(saved) } : emptyForm;
    } catch {
        return emptyForm;
    }
}

export default function CreatePost() {
    const [form, setForm] = useState(loadDraft);
    const [file, setFile] = useState<File | null>(null);
    const [error, setError] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);
    const [createdPostId, setCreatedPostId] = useState<string | null>(null);

    const navigate = useNavigate();

    const auth = useContext(AuthContext);
    if (!auth) throw new Error("AuthContext not found");

    const { data: categoryData, fetchError, isLoading } =
        useAxiosFetch<CategoryType[]>(`/categories`);

    const categories: CategoryType[] = categoryData ?? [];

    useEffect(() => {
        if (fetchError) {
            setError(fetchError);
        }
    }, [fetchError]);
    useEffect(() => {
        if (isLoading) {
            setLoading(true);
        } else {
            setLoading(false);
        }
    }, [isLoading]);

    useEffect(() => {
        if (success) {
            const timer = setTimeout(() => {
                navigate(`/posts/${createdPostId}`);
            }, 500);

            return () => clearTimeout(timer); // cleanup
        }
    }, [success, navigate]);

    useEffect(() => {
        try {
            const draft = JSON.stringify(form);
            if (draft === JSON.stringify(emptyForm)) {
                sessionStorage.removeItem(CREATE_POST_DRAFT_KEY);
            } else {
                sessionStorage.setItem(CREATE_POST_DRAFT_KEY, draft);
            }
        } catch {
            // storage unavailable (private mode / quota) - ignore
        }
    }, [form]);

    if (auth.loading) {
        return (
            <div className="loader-wrapper">
                <div className="loader"></div>
            </div>);
    }

    if (!auth.user) {
        return <div>Not authenticated</div>;
    }

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setForm({ ...form, [name]: value });
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) setFile(e.target.files[0]);
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const formData = new FormData();
            formData.append("title", form.title);
            formData.append("postCategory", form.postCategory);
            formData.append("postContent", form.postContent);
            formData.append("videoSrc", form.videoSrc);
            formData.append("published", String(form.published));
            if (file) formData.append("image", file);

            const post = await createPost(formData);
            setCreatedPostId(post.data.id);

            setSuccess(true);
            setError("");
            setForm(emptyForm);
            setFile(null);
            setIsSubmitting(false);
        } catch (err: any) {
            const res = err.response?.data;
            setError(res?.message || "Creation failed");
            setErrors(Array.isArray(res?.errors) ? res.errors : []);
            setIsSubmitting(false);
        }
    };

    return (
        <div className="Form">
            <h1>Create Post</h1>
            {success && <div className="success">Post Created!</div>}
            {error && (
                <div className="error">
                    <h2>Error!</h2>
                    <h3>{error}</h3>
                    {errors.length > 0 && (
                        <ul>
                            {errors.map((errMsg, i) => (
                                <li key={i}>{errMsg}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
            {loading && (
                <div className="loader-wrapper">
                    <div className="loader"></div>
                </div>)}
            <form onSubmit={handleSubmit}>
                <label>Title</label>
                <input name="title" value={form.title} onChange={handleChange} />
                <label>Category</label>
                <select
                    name="postCategory"
                    value={form.postCategory}
                    onChange={handleChange}
                >
                    <option value="">Select a category</option>

                    {categories.map((cat) => (
                        <option value={cat.id} key={cat.id}>
                            {cat.name}
                        </option>
                    ))}
                </select>
                <Link to={`/categories/create`} className='readmore'><p>Is something missing? Submit an option!</p></Link>
                <label>Image</label>
                <input type="file" accept="image/*" onChange={handleFileChange} />
                <label>Post Content</label>
                <textarea
                    name="postContent"
                    value={form.postContent}
                    onChange={handleChange}
                    rows={5}
                />
                <label>YouTube Video Source Link</label>
                <input name="videoSrc" value={form.videoSrc} onChange={handleChange} />
                <label>Published</label>
                <div className="radio-group">
                    <label>
                        <input
                            type="radio"
                            name="published"
                            value="true"
                            checked={form.published === true}
                            onChange={() => setForm({ ...form, published: true })}
                        />
                        True
                    </label>
                    <label >
                        <input
                            type="radio"
                            name="published"
                            value="false"
                            checked={form.published === false}
                            onChange={() => setForm({ ...form, published: false })}
                        />
                        False
                    </label>
                </div>

                <button className="fullWidth-btn" type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Creating Post...' : 'Create Post'}
                </button>
            </form>
        </div>
    );
}