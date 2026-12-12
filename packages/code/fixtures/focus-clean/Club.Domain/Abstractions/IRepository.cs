// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Abstractions;

public interface IRepository<T>
{
    Task<T?> Find(Guid id);
}

public interface IReadRepository<T>
{
    Task<IReadOnlyList<T>> All();
}
